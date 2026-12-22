package pi

import "embed"

//go:embed all:workers/arm64
var binaries embed.FS
