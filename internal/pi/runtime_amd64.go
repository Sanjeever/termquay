package pi

import "embed"

//go:embed all:runtime/amd64
var binaries embed.FS
