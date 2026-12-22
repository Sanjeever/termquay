//go:build darwin || linux

package sandbox

import (
	"context"
	"os"
	"path/filepath"
)

func Prepare(string) error { return nil }
func Release(string) error { return nil }

func Start(ctx context.Context, binary string, args []string, stdin, stdout *os.File) (func() error, error) {
	path, err := filepath.EvalSymlinks(binary)
	if err != nil {
		return nil, err
	}
	cmd, err := command(ctx, path, args)
	if err != nil {
		return nil, err
	}
	cmd.Dir = filepath.Dir(path)
	cmd.Env = []string{"DO_NOT_TRACK=1"}
	cmd.Stdin, cmd.Stdout = stdin, stdout
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	return cmd.Wait, nil
}
