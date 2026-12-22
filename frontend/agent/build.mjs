import { build } from 'vite';
import { builtinModules } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';

// The Go executable embeds a private worker, outside the WebView's asset server.
const dir = resolve('../internal/pi/dist');
await mkdir(dir, { recursive: true });
const os = process.platform === 'win32' ? 'windows' : process.platform;
const arch = process.arch === 'x64' ? 'amd64' : process.arch;
const pkg =
  os === 'windows'
    ? 'node-win'
    : os === 'darwin' && arch === 'arm64'
      ? 'node-bin-darwin'
      : 'node-' + os;
const binary = resolve(
  'node_modules',
  pkg + '-' + process.arch,
  'bin',
  os === 'windows' ? 'node.exe' : 'node',
);
const runtime = await readFile(binary);
await writeFile(resolve(dir, os + '-' + arch + '.gz'), gzipSync(runtime, { level: 1 }));
await build({
  configFile: false,
  build: {
    target: 'es2023',
    outDir: dir,
    emptyOutDir: false,
    copyPublicDir: false,
    lib: { entry: 'agent/main.ts', formats: ['es'], fileName: () => 'agent.mjs' },
    rolldownOptions: {
      external: [...builtinModules, /^node:/],
      output: { codeSplitting: false },
    },
  },
});
