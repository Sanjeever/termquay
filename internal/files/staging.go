package files

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"io/fs"
	"os"
	"path"
	"strings"

	appmessage "github.com/Sanjeever/termquay/internal/message"
	"github.com/pkg/sftp"
)

func CreateStaging(client *sftp.Client, parent string) (string, error) {
	info, err := client.Stat(parent)
	if err != nil {
		return "", err
	}
	if !info.IsDir() {
		return "", appmessage.New("backend:temporaryFileParentPathIsNotADirectory", "临时文件的父路径不是目录")
	}
	if info.Mode().Perm()&0022 != 0 && info.Mode()&os.ModeSticky == 0 {
		return createOutsideStaging(client, parent)
	}
	return makeStaging(client, parent)
}

func createOutsideStaging(client *sftp.Client, parent string) (string, error) {
	unavailable := appmessage.New("backend:noProtectedUploadStaging", "目标目录所在挂载点没有可用的私有暂存目录")
	if _, ok := client.HasExtension("statvfs@openssh.com"); !ok {
		return "", unavailable
	}
	canonical, err := client.RealPath(parent)
	if err != nil {
		return "", err
	}
	home, uid, err := writeAccount(client)
	if err != nil {
		return "", err
	}
	volume, err := client.StatVFS(canonical)
	if err != nil {
		return "", err
	}
	if volume.Fsid == 0 {
		return "", unavailable
	}
	var candidates []string
	for candidate := path.Dir(canonical); ; candidate = path.Dir(candidate) {
		if candidate != canonical {
			candidates = append(candidates, candidate)
		}
		if candidate == "/" || candidate == "." {
			break
		}
	}
	candidates = append(candidates, home, "/tmp")
	seen := map[string]bool{canonical: true}
	for _, candidate := range candidates {
		if seen[candidate] {
			continue
		}
		seen[candidate] = true
		protected, err := protectedWriteDirectory(client, candidate, uid, true)
		if err != nil {
			if errors.Is(err, fs.ErrNotExist) || errors.Is(err, fs.ErrPermission) {
				continue
			}
			return "", err
		}
		if !protected {
			continue
		}
		candidateVolume, err := client.StatVFS(candidate)
		if err != nil {
			return "", err
		}
		if candidateVolume.Fsid != volume.Fsid {
			continue
		}
		staging, err := makeStaging(client, candidate)
		if err == fs.ErrPermission {
			continue
		}
		return staging, err
	}
	return "", unavailable
}

func writeAccount(client *sftp.Client) (string, uint32, error) {
	home, err := client.RealPath(".")
	if err != nil {
		return "", 0, err
	}
	info, err := client.Lstat(home)
	if err != nil {
		return "", 0, err
	}
	attributes, ok := info.Sys().(*sftp.FileStat)
	if !ok {
		return "", 0, appmessage.New("backend:serverDidNotProvideIdentifiableFileAttributes", "服务端未提供可识别的文件属性")
	}
	return home, attributes.UID, nil
}

// Sticky ancestors protect entries owned by root or by the account.
func protectedWriteDirectory(client *sftp.Client, directory string, uid uint32, allowStickyLeaf bool) (bool, error) {
	if !path.IsAbs(directory) || directory != path.Clean(directory) {
		return false, nil
	}
	current := "/"
	for _, part := range strings.Split(directory, "/") {
		current = path.Join(current, part)
		info, err := client.Lstat(current)
		if err != nil {
			return false, err
		}
		attributes, ok := info.Sys().(*sftp.FileStat)
		if !ok || !info.IsDir() || (attributes.UID != 0 && attributes.UID != uid) {
			return false, nil
		}
		stickyAllowed := info.Mode()&os.ModeSticky != 0 && (current != directory || allowStickyLeaf)
		if info.Mode().Perm()&0022 != 0 && !stickyAllowed {
			return false, nil
		}
	}
	return true, nil
}

func makeStaging(client *sftp.Client, parent string) (string, error) {
	var token [16]byte
	if _, err := rand.Read(token[:]); err != nil {
		return "", err
	}
	dir := path.Join(parent, ".termquay-"+hex.EncodeToString(token[:]))
	if err := client.Mkdir(dir); err != nil {
		return "", err
	}
	if err := client.Chmod(dir, 0700); err != nil {
		return "", appmessage.Errorf("backend:couldNotProtectRemoteStaging", "无法限制远端暂存目录权限：%w", errors.Join(err, client.RemoveDirectory(dir)))
	}
	return dir, nil
}

func RemoveStaging(client *sftp.Client, dir string) error {
	if err := ValidateStaging(client, dir); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return err
	}
	err := client.Remove(path.Join(dir, "data"))
	if errors.Is(err, os.ErrNotExist) {
		err = nil
	}
	dirErr := client.RemoveDirectory(dir)
	if errors.Is(dirErr, os.ErrNotExist) {
		dirErr = nil
	}
	return errors.Join(err, dirErr)
}

func ValidateStaging(client *sftp.Client, dir string) error {
	info, err := client.Lstat(dir)
	if err != nil {
		return err
	}
	if !info.IsDir() || info.Mode().Perm() != 0700 {
		return appmessage.New("backend:remoteStagingProtectionChanged", "远端暂存目录类型或权限已变化")
	}
	return nil
}
