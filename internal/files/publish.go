package files

import (
	"context"
	"crypto/rand"
	_ "embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"path"
	"regexp"
	"strings"
	"time"

	appmessage "github.com/Sanjeever/termquay/internal/message"
	"github.com/pkg/sftp"
)

//go:embed windows_publish.ps1
var windowsPublish string

// Publisher uses the owning SSH instance for Windows ACL operations.
type Publisher struct {
	// PowerShell is nil on POSIX hosts.
	PowerShell func(context.Context, string) error
}

var stageName = regexp.MustCompile(`^\.termquay-[a-f0-9]{32}$`)
var drivePath = regexp.MustCompile(`^/[a-zA-Z]:/`)

func nativePath(remote string) (string, error) {
	if !drivePath.MatchString(remote) || len(remote) > 4096 || path.Clean(remote) != remote || strings.ContainsAny(remote[3:], "\\:\x00\r\n*?\"<>|") {
		return "", appmessage.New("backend:windowsPath", "请使用 Windows 盘符绝对路径")
	}
	for _, part := range strings.Split(remote[4:], "/") {
		if strings.HasSuffix(part, ".") || strings.HasSuffix(part, " ") {
			return "", appmessage.New("backend:windowsPath", "请使用 Windows 盘符绝对路径")
		}
	}
	return strings.ReplaceAll(remote[1:], "/", "\\"), nil
}

func (p Publisher) windows(ctx context.Context, action, stage, target, revision string) error {
	if !stageName.MatchString(path.Base(stage)) || target != "" && path.Dir(stage) != path.Dir(target) {
		return appmessage.New("backend:remoteStagingProtectionChanged", "远端暂存目录类型或权限已变化")
	}
	dir, err := nativePath(stage)
	if err != nil {
		return err
	}
	if target != "" {
		target, err = nativePath(target)
		if err != nil {
			return err
		}
	}
	hash, _, _ := strings.Cut(revision, ":")
	args, err := json.Marshal(map[string]string{"action": action, "stage": dir, "target": target, "hash": hash})
	if err != nil {
		return err
	}
	script := "$request=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + base64.StdEncoding.EncodeToString(args) + "')) | ConvertFrom-Json\n" + windowsPublish
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	return p.PowerShell(ctx, script)
}

func (p Publisher) Create(ctx context.Context, c *sftp.Client, target string) (string, error) {
	if p.PowerShell == nil {
		return CreateStaging(c, path.Dir(target))
	}
	var nonce [16]byte
	if _, err := rand.Read(nonce[:]); err != nil {
		return "", err
	}
	stage := path.Join(path.Dir(target), ".termquay-"+hex.EncodeToString(nonce[:]))
	if err := p.windows(ctx, "create", stage, target, ""); err != nil {
		return "", appmessage.Errorf("backend:couldNotProtectRemoteStaging", "无法限制远端暂存目录权限：%w", err)
	}
	// Seeing the new, unpredictable directory through SFTP checks both namespaces.
	info, err := c.Lstat(stage)
	if err == nil && !info.IsDir() {
		err = appmessage.New("backend:remoteStagingProtectionChanged", "远端暂存目录类型或权限已变化")
	}
	if err != nil {
		return "", errors.Join(err, p.Remove(ctx, c, stage))
	}
	return stage, nil
}

func (p Publisher) Validate(ctx context.Context, c *sftp.Client, stage string) error {
	if p.PowerShell == nil {
		return ValidateStaging(c, stage)
	}
	return p.windows(ctx, "validate", stage, "", "")
}

func (p Publisher) Remove(ctx context.Context, c *sftp.Client, stage string) error {
	if p.PowerShell == nil {
		return RemoveStaging(c, stage)
	}
	return p.windows(context.WithoutCancel(ctx), "remove", stage, "", "")
}

func (p Publisher) Publish(ctx context.Context, c *sftp.Client, stage, target string, existing bool, revision string, direct bool) error {
	if p.PowerShell == nil {
		if existing {
			return c.PosixRename(path.Join(stage, "data"), target)
		}
		return c.Rename(path.Join(stage, "data"), target)
	}
	action := "new"
	if existing {
		action = "replace"
	}
	if direct {
		action = "direct"
	}
	err := p.windows(ctx, action, stage, target, revision)
	if err != nil && direct {
		return DirectWriteError(err)
	}
	return err
}
