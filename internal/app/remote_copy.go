package app

import (
	"context"
	"errors"

	"io"
	"os"
	"path"
	"time"

	"github.com/Sanjeever/termquay/internal/files"
	appmessage "github.com/Sanjeever/termquay/internal/message"
	terminal "github.com/Sanjeever/termquay/internal/ssh"
	"github.com/pkg/sftp"
)

func (a *AppService) remoteCopyOperation(workspace, sourcePath, targetPath string, overwrite bool, targetOwner *terminal.Terminal, info os.FileInfo, expected transferExpectation) func(context.Context, func(int64, int64)) error {
	return func(ctx context.Context, report func(int64, int64)) (result error) {
		if !info.Mode().IsRegular() || info.Mode()&(os.ModeSetuid|os.ModeSetgid|os.ModeSticky) != 0 {
			return appmessage.New("backend:copySupportsRegularFilesWithoutSpecialPermissionBits", "复制支持无特殊权限位的普通文件")
		}
		ctx, cancel := context.WithCancel(ctx)
		defer cancel()
		a.mu.Lock()
		sourceWorkspace := a.workspaces[workspace]
		a.mu.Unlock()
		if sourceWorkspace == nil {
			return appmessage.New("backend:sourceWorkspaceClosed", "来源工作区已关闭")
		}
		stopSource := context.AfterFunc(sourceWorkspace.ctx, cancel)
		defer stopSource()
		currentSource, err := a.terminal(workspace)
		if err != nil {
			return err
		}
		if currentSource != targetOwner {
			return appmessage.New("backend:theCopySConnectionChanged", "复制所属连接已变化")
		}
		s, releaseSource, err := a.fileClient(ctx, workspace)
		if err != nil {
			return err
		}
		defer releaseSource()
		d, releaseTarget, err := a.fileWriteClient(ctx, workspace)
		if err != nil {
			return err
		}
		defer releaseTarget()
		canonicalSource, err := s.RealPath(sourcePath)
		if err != nil {
			return err
		}
		canonicalParent, err := d.RealPath(path.Dir(targetPath))
		if err != nil {
			return err
		}
		if canonicalSource == path.Join(canonicalParent, path.Base(targetPath)) {
			return appmessage.New("backend:sourceAndDestinationAreTheSameFile", "源文件与目标相同")
		}
		before, err := d.Lstat(targetPath)
		if err != nil && !os.IsNotExist(err) {
			return err
		}
		if expected.targetExists && (before == nil || !files.SameSyncNode(files.SyncInfo(before), expected.target)) || !expected.targetExists && before != nil {
			return appmessage.New("backend:destinationChangedAfterPreview", "目标自预览后已变化")
		}
		if before != nil && (!overwrite || !before.Mode().IsRegular()) {
			return appmessage.New("backend:destinationExistsOrIsNotARegularFile", "同名目标已存在或不是普通文件")
		}
		if before != nil && before.Mode()&(os.ModeSetuid|os.ModeSetgid|os.ModeSticky) != 0 {
			return appmessage.New("backend:cannotOverwriteFilesWithSpecialPermissionBits", "不能覆盖含特殊权限位的文件")
		}
		publish := publisher(ctx, targetOwner)
		if before != nil && publish.PowerShell == nil {
			if _, ok := d.HasExtension("posix-rename@openssh.com"); !ok {
				return appmessage.New("backend:serverDoesNotSupportSafeOverwriting", "服务端不支持安全覆盖")
			}
		}
		current, err := s.Lstat(sourcePath)
		if err != nil {
			return err
		}
		if !files.SameSyncNode(files.SyncInfo(info), files.SyncInfo(current)) {
			return appmessage.New("backend:sourceFileChangedSubmitTheCopyAgain", "源文件已变化，请重新提交复制")
		}
		input, err := s.Open(sourcePath)
		if err != nil {
			return err
		}
		defer input.Close()
		staging, err := publish.Create(ctx, d, targetPath)
		if err != nil {
			return err
		}
		defer func() {
			cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
			defer cancel()
			client, err := targetOwner.FileClient(cleanup)
			if err == nil {
				err = publish.Remove(cleanup, client, staging)
				client.Close()
			}
			if err != nil {
				result = errors.Join(result, appmessage.Errorf("backend:couldNotCleanRemoteStagingPath", "远端暂存清理失败 %s: %w", staging, err))
			}
		}()
		temporary := path.Join(staging, "data")
		output, err := d.OpenFile(temporary, os.O_WRONLY|os.O_CREATE|os.O_EXCL)
		if err != nil {
			return err
		}
		defer output.Close()
		writer := &transferWriter{ctx: ctx, writer: output, report: report, total: info.Size(), limit: a.transferRate.Load}
		report(0, info.Size())
		n, err := io.CopyBuffer(writer, io.LimitReader(input, info.Size()+1), make([]byte, 64<<10))
		if err != nil {
			return err
		}
		if n != info.Size() {
			return appmessage.New("backend:sourceFileSizeChangedDuringCopy", "复制期间源文件大小已变化")
		}
		if publish.PowerShell == nil {
			mode := info.Mode().Perm()
			if before != nil {
				mode = before.Mode().Perm()
				attributes, ok := before.Sys().(*sftp.FileStat)
				if !ok {
					return appmessage.New("backend:destinationDidNotProvideIdentifiableOwnershipAttributes", "目标未提供可识别的所有者属性")
				}
				if err = output.Chown(int(attributes.UID), int(attributes.GID)); err != nil {
					return err
				}
			}
			if err = output.Chmod(mode); err != nil {
				return err
			}
		}
		if err = output.Close(); err != nil {
			return err
		}
		if err = d.Chtimes(temporary, info.ModTime(), info.ModTime()); err != nil {
			return err
		}
		current, err = s.Lstat(sourcePath)
		if err != nil {
			return err
		}
		if !files.SameSyncNode(files.SyncInfo(info), files.SyncInfo(current)) {
			return appmessage.New("backend:sourceFileChangedDuringCopy", "复制期间源文件已变化")
		}
		latest, err := d.Lstat(targetPath)
		if before == nil {
			if !os.IsNotExist(err) {
				return appmessage.New("backend:destinationAppearedOrCouldNotBeVerifiedDuring", "复制期间目标出现或无法核对，发布已阻止")
			}
		} else if err != nil || !files.SameSyncNode(files.SyncInfo(before), files.SyncInfo(latest)) {
			return appmessage.New("backend:destinationChangedDuringCopy", "复制期间目标已变化")
		}
		if err = ctx.Err(); err != nil {
			return err
		}
		return publish.Publish(ctx, d, staging, targetPath, before != nil, "", false)
	}
}
