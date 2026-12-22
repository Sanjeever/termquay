package app

import (
	"context"
	"errors"
	"io"
	"os"
	"path"

	"sort"
	"strings"
	"time"

	"github.com/Sanjeever/termquay/internal/files"
	appmessage "github.com/Sanjeever/termquay/internal/message"
)

type cliDirectory struct {
	Path      string        `json:"path"`
	Parent    string        `json:"parent"`
	Entries   []files.Entry `json:"entries"`
	Truncated bool          `json:"truncated"`
}

func (a *AppService) listCLIDirectory(ctx context.Context, workspace, directory string) (cliDirectory, error) {
	view := cliDirectory{Entries: []files.Entry{}}
	ctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	if len(directory) > 4096 || strings.ContainsRune(directory, 0) {
		return view, appmessage.New("backend:invalidDirectoryPath", "目录路径无效")
	}
	select {
	case a.fileSlots <- struct{}{}:
	case <-ctx.Done():
		return view, ctx.Err()
	}
	defer func() { <-a.fileSlots }()
	a.mu.Lock()
	owner := a.workspaces[workspace]
	a.mu.Unlock()
	if owner == nil {
		return view, appmessage.New("backend:sSHWorkspaceClosed", "SSH 工作区已关闭")
	}
	stopOwner := context.AfterFunc(owner.ctx, cancel)
	defer stopOwner()
	client, err := owner.terminal.DirectoryClient(ctx)
	if err != nil {
		return view, err
	}
	defer client.Close()
	stop := context.AfterFunc(ctx, func() { client.Close() })
	defer stop()
	if directory == "" {
		directory = "."
	}
	directory, err = client.RealPath(directory)
	if err != nil {
		return view, err
	}
	file, err := client.OpenDir(directory)
	if err != nil {
		return view, err
	}
	defer file.Close()

	view.Parent = path.Dir(directory)
	view.Path = directory
	for {
		if err := ctx.Err(); err != nil {
			return view, err
		}
		items, err := file.ReaddirContext(ctx, 128)
		for _, item := range items {
			if item.Name() == "." || item.Name() == ".." {
				continue
			}
			if len(view.Entries) == 512 {
				view.Truncated = true
				break
			}
			view.Entries = append(view.Entries, files.Entry{Name: item.Name(), Path: path.Join(directory, item.Name()), Directory: item.IsDir(), Size: item.Size(), Symlink: item.Mode()&os.ModeSymlink != 0, Mode: item.Mode().String(), Modified: item.ModTime().UnixMilli()})
		}
		if view.Truncated {
			break
		}
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return view, err
		}
	}
	sort.Slice(view.Entries, func(i, j int) bool {
		a, b := view.Entries[i], view.Entries[j]
		if a.Directory != b.Directory {
			return a.Directory
		}
		return a.Name < b.Name
	})
	return view, nil
}
