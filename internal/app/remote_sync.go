package app

import (
	"context"

	"os"
	"path"

	"github.com/Sanjeever/termquay/internal/files"
	appmessage "github.com/Sanjeever/termquay/internal/message"
)

func (a *AppService) scanWorkspaceDirectory(ctx context.Context, workspace, root string, exclude []string) (string, map[string]files.SyncNode, error) {
	select {
	case a.fileSlots <- struct{}{}:
	case <-ctx.Done():
		return "", nil, ctx.Err()
	}
	defer func() { <-a.fileSlots }()
	owner, err := a.terminal(workspace)
	if err != nil {
		return "", nil, err
	}
	client, err := owner.DirectoryClient(ctx)
	if err != nil {
		return "", nil, err
	}
	defer client.Close()
	stop := context.AfterFunc(ctx, func() { client.Close() })
	defer stop()
	return files.ScanRemoteSync(ctx, client, root, exclude...)
}

func (a *AppService) remoteSyncEntry(ctx context.Context, plan *directorySyncPlan, entry files.SyncEntry, report func(int64, int64)) error {
	targetOwner, err := a.terminal(plan.workspace)
	if err != nil {
		return err
	}
	source, releaseSource, err := a.fileClient(ctx, plan.workspace)
	if err != nil {
		return err
	}
	sourceBase := path.Dir(plan.pasteSources[entry.Path])
	sourceRelative := path.Base(plan.pasteSources[entry.Path])
	sourceRoot, err := source.RealPath(sourceBase)
	if err == nil && sourceRoot != sourceBase {
		err = appmessage.New("backend:sourceRootDirectoryChanged", "来源根目录已变化")
	}
	if err == nil {
		err = checkRemoteSyncPath(source, sourceRoot, sourceRelative, false)
	}
	if err != nil {
		releaseSource()
		return err
	}
	sourcePath := path.Join(sourceRoot, sourceRelative)
	info, err := source.Lstat(sourcePath)
	releaseSource()
	if err != nil {
		return err
	}
	if !files.SameSyncNode(files.SyncInfo(info), plan.source[entry.Path]) {
		return appmessage.New("backend:sourceChangedAfterPreview", "来源自预览后已变化")
	}
	target, releaseTarget, err := a.fileWriteClient(ctx, plan.workspace)
	if err != nil {
		return err
	}
	targetRoot, err := target.RealPath(plan.preview.Remote)
	if err == nil && targetRoot != plan.preview.Remote {
		err = appmessage.New("backend:destinationRootDirectoryChanged", "目标根目录已变化")
	}
	if err == nil {
		err = checkRemoteSyncPath(target, targetRoot, entry.Path, true)
	}
	if err != nil {
		releaseTarget()
		return err
	}
	targetPath := path.Join(targetRoot, entry.Path)
	previous, statErr := target.Lstat(targetPath)
	old, exists := plan.target[entry.Path]
	if exists && (statErr != nil || !files.SameSyncNode(files.SyncInfo(previous), old)) || !exists && !os.IsNotExist(statErr) {
		releaseTarget()
		return appmessage.New("backend:destinationChangedAfterPreviewOrCannotBeVerified", "目标自预览后已变化或无法核对")
	}
	if entry.Directory {
		err = target.Mkdir(targetPath)
		releaseTarget()
		return err
	}
	releaseTarget()
	expected := transferExpectation{source: plan.source[entry.Path], target: old, targetExists: exists}
	return a.remoteCopyOperation(plan.workspace, sourcePath, targetPath, exists, targetOwner, info, expected)(ctx, report)
}
