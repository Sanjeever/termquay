package sandbox

import (
	"context"
	"os/exec"
)

// Bind the path as data rather than interpolating it into the Seatbelt policy.
// Inherited pipes carry all input and output. No process-fork or network grants.
const profile = `(version 1)
(deny default)
(allow process-exec (literal (param "WORKER")))
(allow file-read-metadata sysctl-read)
; libignition reads the root directory during startup. Do not grant its descendants.
(allow file-read-data (literal "/"))
(allow file-read* file-map-executable
 (literal (param "WORKER"))
 (subpath "/System/Library")
 (subpath "/usr/lib")
 (subpath "/usr/share/icu")
 (subpath "/System/Volumes/Preboot/Cryptexes/OS/usr/lib"))
(allow file-read* (literal "/dev/random") (literal "/dev/urandom"))
(allow file-read* file-write* (literal "/dev/null"))
(allow mach-lookup (global-name "com.apple.system.logger"))
(allow signal (target self))`

func command(ctx context.Context, path string, args []string) (*exec.Cmd, error) {
	argv := []string{"-D", "WORKER=" + path, "-p", profile, path}
	return exec.CommandContext(ctx, "/usr/bin/sandbox-exec", append(argv, args...)...), nil
}
