package pi

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
)

func startWorker(ctx context.Context, binary string, args []string, stdin, stdout *os.File) (func() error, error) {
	cmd := exec.CommandContext(ctx, binary, args...)
	cmd.Dir = filepath.Dir(binary)
	cmd.Env = []string{"NODE_NO_WARNINGS=1"}
	cmd.Stdin, cmd.Stdout = stdin, stdout
	configureProcess(cmd)
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	return cmd.Wait, nil
}
