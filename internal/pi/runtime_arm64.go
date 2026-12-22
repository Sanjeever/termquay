package pi

import "embed"

//go:embed all:runtime/arm64
var binaries embed.FS
