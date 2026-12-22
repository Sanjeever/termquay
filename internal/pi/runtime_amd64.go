package pi

import "embed"

//go:embed all:workers/amd64
var binaries embed.FS
