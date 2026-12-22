package app

import (
	"encoding/base64"

	appmessage "github.com/Sanjeever/termquay/internal/message"
	"github.com/wailsapp/wails/v3/pkg/application"
)

type remoteFileClipboard struct {
	workspace string
	paths     []string
	token     string
}

func (a *AppService) CopyRemoteFiles(id string, paths []string) error {
	if err := validateRemotePaths(paths); err != nil {
		return err
	}
	clipboard := &remoteFileClipboard{workspace: id, paths: append([]string(nil), paths...), token: "termquay://files/" + base64.RawURLEncoding.EncodeToString(randomBytes(24))}
	a.fileClipboardMu.Lock()
	defer a.fileClipboardMu.Unlock()
	a.mu.Lock()
	if a.closed || a.workspaces[id] == nil {
		a.mu.Unlock()
		return appmessage.New("backend:sSHWorkspaceClosed", "SSH 工作区已关闭")
	}
	a.mu.Unlock()
	if !application.Get().Clipboard.SetText(clipboard.token) {
		return appmessage.New("backend:couldNotWriteFileClipboard", "无法写入文件剪贴板")
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.closed || a.workspaces[id] == nil {
		return appmessage.New("backend:sSHWorkspaceClosed", "SSH 工作区已关闭")
	}
	a.fileClipboard = clipboard
	return nil
}

func (a *AppService) pasteLocalFiles(id, directory string) error {
	paths, err := localClipboardFiles()
	if err != nil {
		return err
	}
	preview, err := a.prepareUploads(id, directory, paths)
	if err != nil {
		return err
	}
	preview.Source = "本机剪贴板"
	a.mu.Lock()
	if a.uploadPreview != nil && a.uploadPreview.view.ID == preview.ID {
		a.uploadPreview.view.Source = preview.Source
	}
	a.mu.Unlock()
	application.Get().Event.Emit("files:upload-prepared", UploadPreparation{Preview: preview})
	return nil
}
