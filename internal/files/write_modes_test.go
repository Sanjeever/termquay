package files

import (
	"errors"
	"io"
	"net"
	"os"
	"path"
	"strings"
	"testing"

	"github.com/pkg/sftp"
)

type writeModeCommands struct{ sftp.PosixRenameFileCmder }

func (h writeModeCommands) Filecmd(r *sftp.Request) error {
	if r.Method == "Setstat" && strings.HasPrefix(path.Base(r.Filepath), ".termquay-") {
		return nil
	}
	return h.PosixRenameFileCmder.Filecmd(r)
}

func (h writeModeCommands) StatVFS(r *sftp.Request) (*sftp.StatVFS, error) {
	id := uint64(1)
	if r.Filepath == "/other-mount" {
		id = 2
	}
	return &sftp.StatVFS{Fsid: id}, nil
}

type writeModeList struct{ sftp.FileLister }

func (h writeModeList) Filelist(r *sftp.Request) (sftp.ListerAt, error) {
	return h.list(r, h.FileLister.Filelist)
}

func (h writeModeList) Lstat(r *sftp.Request) (sftp.ListerAt, error) {
	return h.list(r, h.FileLister.(sftp.LstatFileLister).Lstat)
}

func (h writeModeList) list(r *sftp.Request, list func(*sftp.Request) (sftp.ListerAt, error)) (sftp.ListerAt, error) {
	entries, err := list(r)
	if err != nil {
		return nil, err
	}
	switch {
	case r.Filepath == "/shared" || r.Filepath == "/other-mount":
		return writeModeEntries{entries, os.ModeDir | 0775}, nil
	case strings.HasPrefix(path.Base(r.Filepath), ".termquay-"):
		return writeModeEntries{entries, os.ModeDir | 0700}, nil
	default:
		return entries, nil
	}
}

type writeModeEntries struct {
	sftp.ListerAt
	mode os.FileMode
}

func (l writeModeEntries) ListAt(items []os.FileInfo, offset int64) (int, error) {
	n, err := l.ListerAt.ListAt(items, offset)
	for i := range items[:n] {
		items[i] = writeModeInfo{items[i], l.mode}
	}
	return n, err
}

type writeModeInfo struct {
	os.FileInfo
	mode os.FileMode
}

func (i writeModeInfo) Mode() os.FileMode { return i.mode }

func TestStagedAndDirectWriteModes(t *testing.T) {
	handlers := sftp.InMemHandler()
	handlers.FileCmd = writeModeCommands{handlers.FileCmd.(sftp.PosixRenameFileCmder)}
	handlers.FileList = writeModeList{handlers.FileList}
	local, remote := net.Pipe()
	server := sftp.NewRequestServer(remote, handlers)
	go func() { _ = server.Serve(); server.Close() }()
	client, err := sftp.NewClientPipe(local, local)
	if err != nil {
		local.Close()
		t.Fatal(err)
	}
	t.Cleanup(func() { client.Close() })
	for _, directory := range []string{"/shared", "/other-mount", "/private"} {
		if err := client.Mkdir(directory); err != nil {
			t.Fatal(err)
		}
	}
	for _, name := range []string{"/shared/config", "/private/config"} {
		file, err := client.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := io.WriteString(file, "before\n"); err != nil {
			t.Fatal(err)
		}
		if err := file.Close(); err != nil {
			t.Fatal(err)
		}
	}
	staged, err := Read(client, "/shared/config")
	if err != nil {
		t.Fatal(err)
	}
	staged.Content = "staged\n"
	if _, err := SaveDirect(client, staged); err == nil {
		t.Fatal("direct replacement accepted a shared parent")
	}
	if result, err := Save(client, staged); err != nil || result.Content != staged.Content {
		t.Fatalf("staged save in shared directory: %q, %v", result.Content, err)
	}
	if _, err := CreateStaging(client, "/other-mount"); err == nil {
		t.Fatal("staging accepted a different filesystem")
	}
	entries, err := client.ReadDir("/")
	if err != nil || len(entries) != 3 {
		t.Fatalf("staging directory was not cleaned up: %v, %v", entries, err)
	}
	direct, err := Read(client, "/private/config")
	if err != nil {
		t.Fatal(err)
	}
	direct.Content = "x"
	result, err := SaveDirect(client, direct)
	if err != nil || result.Content != direct.Content {
		t.Fatalf("direct save did not truncate: %q, %v", result.Content, err)
	}
	if _, err := SaveDirect(client, direct); err == nil {
		t.Fatal("direct save accepted a stale revision")
	}
	result.Content = ""
	if cleared, err := SaveDirect(client, result); err != nil || cleared.Content != "" {
		t.Fatalf("direct save of an empty draft: %q, %v", cleared.Content, err)
	}
	if _, err := OpenDirectExisting(client, "/private/missing", os.O_WRONLY); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("direct overwrite opened a missing file: %v", err)
	}
}
