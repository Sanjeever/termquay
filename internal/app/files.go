package app

import (
	"context"
	"fmt"
	"strings"

	"os"
	"path"
	"time"

	"github.com/Sanjeever/termquay/internal/files"
	appmessage "github.com/Sanjeever/termquay/internal/message"
	terminal "github.com/Sanjeever/termquay/internal/ssh"
	"github.com/pkg/sftp"
	directorysftp "github.com/pkg/sftp/v2"
	"github.com/wailsapp/wails/v3/pkg/application"
)

func (a *AppService) terminal(id string) (*terminal.Terminal, error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	p := a.workspaces[id]
	if p == nil {
		return nil, appmessage.New("backend:sSHWorkspaceClosed", "SSH 工作区已关闭")
	}
	return p.terminal, nil
}

func (a *AppService) fileClient(ctx context.Context, id string) (*sftp.Client, func(), error) {
	select {
	case a.fileSlots <- struct{}{}:
	case <-ctx.Done():
		return nil, nil, ctx.Err()
	}
	t, err := a.terminal(id)
	if err != nil {
		<-a.fileSlots
		return nil, nil, err
	}
	c, err := t.FileClient(ctx)
	if err != nil {
		<-a.fileSlots
		return nil, nil, err
	}
	stop := context.AfterFunc(ctx, func() { c.Close() })
	return c, func() { stop(); c.Close(); <-a.fileSlots }, nil
}

func (a *AppService) SetWorkspaceBrowseOnly(id string, enabled bool) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	owner := a.workspaces[id]
	if owner == nil {
		return appmessage.New("backend:sSHWorkspaceClosed", "SSH 工作区已关闭")
	}
	owner.browseOnly = enabled
	return nil
}

func (a *AppService) requireFileWrite(id string) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	owner := a.workspaces[id]
	if owner == nil {
		return appmessage.New("backend:sSHWorkspaceClosed", "SSH 工作区已关闭")
	}
	if owner.browseOnly {
		return appmessage.New("backend:workspaceIsInFileBrowsingModeAllowWrites", "当前工作区处于文件浏览模式，请先允许文件写入")
	}
	return nil
}

func (a *AppService) fileWriteClient(ctx context.Context, id string) (*sftp.Client, func(), error) {
	if err := a.requireFileWrite(id); err != nil {
		return nil, nil, err
	}
	return a.fileClient(ctx, id)
}

type directWriteTarget struct{ identity, target, path string }

func (a *AppService) claimDirectWrite(id, remote string) (func(), error) {
	a.mu.Lock()
	defer a.mu.Unlock()
	owner := a.workspaces[id]
	if owner == nil {
		return nil, appmessage.New("backend:sSHWorkspaceClosed", "SSH 工作区已关闭")
	}
	key := directWriteTarget{owner.identity, owner.target, path.Clean(remote)}
	if _, busy := a.directWrites[key]; busy {
		return nil, appmessage.New("backend:directWriteAlreadyRunning", "此文件正在直接写入")
	}
	if a.directWrites == nil {
		a.directWrites = make(map[directWriteTarget]struct{})
	}
	a.directWrites[key] = struct{}{}
	return func() {
		a.mu.Lock()
		delete(a.directWrites, key)
		a.mu.Unlock()
	}, nil
}

func (a *AppService) ReadDirectory(ctx context.Context, id, remote string) (files.Directory, error) {
	c, close, err := a.fileClient(ctx, id)
	if err != nil {
		return files.Directory{}, err
	}
	defer close()
	return files.List(ctx, c, remote)
}
func (a *AppService) ReadRemoteFile(ctx context.Context, id, remote string) (files.Document, error) {
	return a.ReadRemoteFileEncoded(ctx, id, remote, "UTF-8")
}

func (a *AppService) ReadRemoteFileEncoded(ctx context.Context, id, remote, charset string) (files.Document, error) {
	c, close, err := a.fileClient(ctx, id)
	if err != nil {
		return files.Document{}, err
	}
	defer close()
	return files.ReadEncoded(c, remote, charset)
}

func (a *AppService) DownloadFileDraft(document files.Document) error {
	data, err := files.EncodeDocument(document)
	if err != nil {
		return err
	}
	filename, err := application.Get().Dialog.SaveFile().SetMessage(nativeText("Download current file draft", "下载当前文件草稿")).SetFilename(path.Base(document.Path)).PromptForSingleSelection()
	if err != nil || filename == "" {
		return err
	}
	return os.WriteFile(filename, data, 0600)
}
func (a *AppService) SaveRemoteFile(ctx context.Context, id string, document files.Document) (files.Document, error) {
	return a.saveRemoteFile(ctx, id, document, false)
}

func (a *AppService) SaveRemoteFileDirect(ctx context.Context, id string, document files.Document) (files.Document, error) {
	if err := validateRemotePaths([]string{document.Path}); err != nil {
		return files.Document{}, err
	}
	release, err := a.claimDirectWrite(id, document.Path)
	if err != nil {
		return files.Document{}, err
	}
	defer release()
	return a.saveRemoteFile(ctx, id, document, true)
}

func (a *AppService) saveRemoteFile(ctx context.Context, id string, document files.Document, direct bool) (files.Document, error) {
	c, close, err := a.fileWriteClient(ctx, id)
	if err != nil {
		return files.Document{}, err
	}
	defer close()
	t, err := a.terminal(id)
	if err != nil {
		return files.Document{}, err
	}
	return publisher(ctx, t).Save(ctx, c, document, direct)
}

func publisher(ctx context.Context, t *terminal.Terminal) files.Publisher {
	env := t.Environment(ctx)
	if env.OS != "windows" {
		return files.Publisher{}
	}
	return files.Publisher{PowerShell: func(ctx context.Context, script string) error {
		if env.Shell != "powershell" {
			return appmessage.New("backend:windowsPowerShellRequired", "此操作需要 Windows PowerShell")
		}
		result := t.RunScript(ctx, script, "powershell", "UTF-8")
		if result.Error != "" || result.ExitCode != 0 || result.Truncated {
			return appmessage.Errorf("backend:windowsFileOperationFailed", "Windows 文件操作失败：%w", fmt.Errorf("%d: %s", result.ExitCode, strings.TrimSpace(result.Error+" "+result.Stderr)))
		}
		return nil
	}}
}

func (a *AppService) CreateRemoteDirectory(ctx context.Context, id, remote string) error {
	if err := validateRemotePaths([]string{remote}); err != nil {
		return err
	}
	c, close, err := a.fileWriteClient(ctx, id)
	if err != nil {
		return err
	}
	defer close()
	return c.Mkdir(remote)
}

func (a *AppService) CreateRemoteFile(ctx context.Context, id, remote string) error {
	if err := validateRemotePaths([]string{remote}); err != nil {
		return err
	}
	c, release, err := a.fileWriteClient(ctx, id)
	if err != nil {
		return err
	}
	defer release()
	file, err := c.OpenFile(remote, os.O_WRONLY|os.O_CREATE|os.O_EXCL)
	if err != nil {
		return err
	}
	return file.Close()
}
func (a *AppService) RenameRemotePath(ctx context.Context, id, oldPath, newPath string) error {
	if err := validateRemotePaths([]string{oldPath, newPath}); err != nil {
		return err
	}
	c, close, err := a.fileWriteClient(ctx, id)
	if err != nil {
		return err
	}
	defer close()
	return c.Rename(oldPath, newPath)
}
func (a *AppService) DeleteRemotePath(ctx context.Context, id, remote string) error {
	if err := a.requireFileWrite(id); err != nil {
		return err
	}
	if err := validateRemotePaths([]string{remote}); err != nil {
		return err
	}
	c, release, err := a.deleteClient(ctx, id)
	if err != nil {
		return err
	}
	defer release()
	return a.deleteRemotePath(ctx, c, id, remote)
}

type RemoteDeleteProgress struct {
	Workspace string `json:"workspace"`
	Path      string `json:"path"`
	Deleted   int    `json:"deleted"`
}

func init() {
	application.RegisterEvent[RemoteDeleteProgress]("files:delete-progress")
}

func (a *AppService) deleteClient(ctx context.Context, id string) (*directorysftp.Client, func(), error) {
	select {
	case a.fileSlots <- struct{}{}:
	case <-ctx.Done():
		return nil, nil, ctx.Err()
	}
	owner, err := a.terminal(id)
	if err != nil {
		<-a.fileSlots
		return nil, nil, err
	}
	c, err := owner.DirectoryClient(ctx)
	if err != nil {
		<-a.fileSlots
		return nil, nil, err
	}
	stop := context.AfterFunc(ctx, func() { c.Close() })
	return c, func() { stop(); c.Close(); <-a.fileSlots }, nil
}

func (a *AppService) deleteRemotePath(ctx context.Context, c *directorysftp.Client, id, remote string) error {
	last := time.Time{}
	return files.Delete(ctx, c, remote, func(deleted int) {
		if app := application.Get(); app != nil && time.Since(last) >= 150*time.Millisecond {
			last = time.Now()
			app.Event.Emit("files:delete-progress", RemoteDeleteProgress{Workspace: id, Path: remote, Deleted: deleted})
		}
	})
}

type RemotePathResult struct {
	Path         string                 `json:"path"`
	Target       string                 `json:"target"`
	State        string                 `json:"state"`
	Error        string                 `json:"error"`
	ErrorMessage *appmessage.Descriptor `json:"error_message,omitempty"`
}

func validateRemotePaths(paths []string) error {
	if len(paths) == 0 || len(paths) > 64 {
		return appmessage.New("backend:selectFrom1To64PathsPerBatch", "每批需选择 1 至 64 个路径")
	}
	seen := map[string]bool{}
	for _, remote := range paths {
		if len(remote) > 4096 || !path.IsAbs(remote) || path.Clean(remote) != remote || files.IsRemoteRoot(remote) || seen[remote] {
			return appmessage.New("backend:remotePathIsInvalidDuplicatedOrPointsTo", "远端路径无效、重复或指向根目录")
		}
		seen[remote] = true
	}
	return nil
}

func (a *AppService) MoveRemotePaths(ctx context.Context, id string, paths []string, directory string) ([]RemotePathResult, error) {
	if err := a.requireFileWrite(id); err != nil {
		return nil, err
	}
	if err := validateRemotePaths(paths); err != nil {
		return nil, err
	}
	if !path.IsAbs(directory) || path.Clean(directory) != directory || len(directory) > 4096 {
		return nil, appmessage.New("backend:destinationDirectoryMustBeAnAbsoluteRemotePath", "目标目录必须是远端绝对路径")
	}
	c, close, err := a.fileClient(ctx, id)
	if err != nil {
		return nil, err
	}
	defer close()
	info, err := c.Lstat(directory)
	if err != nil {
		return nil, err
	}
	if !info.IsDir() {
		return nil, appmessage.New("backend:destinationMustBeADirectory", "目标必须是目录")
	}
	results := make([]RemotePathResult, 0, len(paths))
	for _, remote := range paths {
		result := RemotePathResult{Path: remote, Target: path.Join(directory, path.Base(remote)), State: "done"}
		if ctx.Err() != nil {
			result.State = "not_run"
			result.Error = ctx.Err().Error()
			result.ErrorMessage = appmessage.Describe(ctx.Err())
		} else if result.Path == result.Target {
			result.State = "skipped"
			result.Error = "源路径与目标相同"
			result.ErrorMessage = appmessage.Describe(appmessage.New("backend:sameSourceDestination", "源路径与目标相同"))
		} else {
			info, err := c.Lstat(remote)
			if err == nil && !(info.Mode().IsRegular() || info.IsDir() || info.Mode()&os.ModeSymlink != 0) {
				err = appmessage.New("backend:movingSpecialFilesIsUnsupported", "不支持移动特殊文件")
			}
			if err == nil {
				_, targetErr := c.Lstat(result.Target)
				if targetErr == nil {
					err = appmessage.New("backend:destinationAlreadyExistsAndWasNotOverwritten", "同名目标已存在，未覆盖")
				} else if !os.IsNotExist(targetErr) {
					err = targetErr
				}
			}
			if err == nil {
				err = c.Rename(remote, result.Target)
			}
			if err != nil {
				result.State = "failed"
				result.Error = err.Error()
				result.ErrorMessage = appmessage.Describe(err)
			}
		}
		results = append(results, result)
	}
	return results, nil
}

func (a *AppService) DeleteRemotePaths(ctx context.Context, id string, paths []string) ([]RemotePathResult, error) {
	if err := a.requireFileWrite(id); err != nil {
		return nil, err
	}
	if err := validateRemotePaths(paths); err != nil {
		return nil, err
	}
	c, close, err := a.deleteClient(ctx, id)
	if err != nil {
		return nil, err
	}
	defer close()
	results := make([]RemotePathResult, 0, len(paths))
	for _, remote := range paths {
		result := RemotePathResult{Path: remote, State: "done"}
		if ctx.Err() != nil {
			result.State = "not_run"
			result.Error = ctx.Err().Error()
			result.ErrorMessage = appmessage.Describe(ctx.Err())
		} else if err := a.deleteRemotePath(ctx, c, id, remote); err != nil {
			result.State = "failed"
			result.Error = err.Error()
			result.ErrorMessage = appmessage.Describe(err)
		}
		results = append(results, result)
	}
	return results, nil
}
