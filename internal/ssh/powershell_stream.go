package ssh

import (
	"bufio"
	"context"
	"encoding/base64"
	"fmt"
	appmessage "github.com/Sanjeever/termquay/internal/message"
	"io"
	"time"
)

func (t *Terminal) commandSlots() chan struct{} {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.commandRequests == nil {
		t.commandRequests = make(chan struct{}, 4)
	}
	return t.commandRequests
}

// Each sample needs a request. Closing stdin ends the collector.
const sampleBootstrap = `$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
[Console]::InputEncoding=[Console]::OutputEncoding=New-Object Text.UTF8Encoding
try {
    $script=[ScriptBlock]::Create([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine())))
    while (($mode=[Console]::ReadLine()) -ne $null) {
        $json=& $script ($mode -eq 'full')
        [Console]::WriteLine([string]$json)
        [Console]::Out.Flush()
    }
} catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }`

func (t *Terminal) WatchPowerShell(ctx context.Context, script string, consume func([]byte) error) error {
	slots := t.commandSlots()
	select {
	case slots <- struct{}{}:
	default:
		return appmessage.New("backend:pendingSSHCommandLimit", "SSH 命令未完成请求达到上限")
	}
	defer func() { <-slots }()
	session, err := t.client.NewSession()
	if err != nil {
		return err
	}
	defer session.Close()
	stop := context.AfterFunc(ctx, func() { session.Close() })
	defer stop()
	deadline := time.AfterFunc(20*time.Second, func() { session.Close() })
	defer deadline.Stop()
	input, err := session.StdinPipe()
	if err != nil {
		return err
	}
	defer input.Close()
	output, err := session.StdoutPipe()
	if err != nil {
		return err
	}
	stderr := &commandOutput{limit: 16 << 10}
	session.Stderr = stderr
	if err = session.Start(encodedPowerShell(sampleBootstrap)); err != nil {
		return err
	}
	if _, err = fmt.Fprintln(input, base64.StdEncoding.EncodeToString([]byte(script))); err != nil {
		return err
	}
	scanner := bufio.NewScanner(output)
	scanner.Buffer(make([]byte, 4096), 256<<10)
	var capacity time.Time
	for ctx.Err() == nil {
		mode := "fast"
		if time.Since(capacity) >= 30*time.Second {
			mode = "full"
			capacity = time.Now()
		}
		if _, err = fmt.Fprintln(input, mode); err != nil {
			return err
		}
		if !scanner.Scan() {
			if err = scanner.Err(); err != nil {
				return err
			}
			input.Close()
			if err = session.Wait(); err != nil {
				return fmt.Errorf("%w: %s", err, stderr.String())
			}
			return io.ErrUnexpectedEOF
		}
		if !deadline.Stop() {
			return context.DeadlineExceeded
		}
		if err = consume(scanner.Bytes()); err != nil {
			return err
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(3 * time.Second):
		}
		deadline.Reset(15 * time.Second)
	}
	return ctx.Err()
}
