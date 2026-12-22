import { build } from 'vite';
import { loadSkillsFromDir } from '@earendil-works/pi-coding-agent';
import { getBuiltinModels, getBuiltinProviders } from '@earendil-works/pi-ai/providers/all';
import { builtinModules } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';

// The Go executable embeds a private worker, outside the WebView's asset server.
const dir = resolve('../internal/pi/dist');
await mkdir(dir, { recursive: true });
const protocols = {
  'openai-completions': 'chat_completions',
  'anthropic-messages': 'messages',
  'openai-responses': 'responses',
};
const catalog = getBuiltinProviders().flatMap((provider) =>
  getBuiltinModels(provider)
    .filter((model) => Object.hasOwn(protocols, model.api))
    .map((model) => ({
      provider,
      model: model.id,
      protocol: protocols[model.api],
      reasoning: model.reasoning,
      context_window: model.contextWindow,
    })),
);
if (!catalog.length) throw new Error('Pi model catalog is empty');
await writeFile(resolve(dir, 'models.json'), JSON.stringify(catalog));
const { skills, diagnostics } = loadSkillsFromDir({
  dir: resolve('agent/skills'),
  source: 'termquay',
});
if (diagnostics.length || !skills.length) throw new Error(JSON.stringify(diagnostics));
const bundled = await Promise.all(
  skills.map(async ({ name, description, filePath }) => ({
    name,
    description,
    kind: 'skill',
    builtin: true,
    content: await readFile(filePath, 'utf8'),
  })),
);
await writeFile(
  resolve(dir, 'skills.json'),
  JSON.stringify(bundled.sort((a, b) => a.name.localeCompare(b.name, 'en'))),
);
const os = process.platform === 'win32' ? 'windows' : process.platform;
// Wails builds both halves of the macOS universal binary from the same assets.
for (const cpu of ['x64', 'arm64']) {
  const arch = cpu === 'x64' ? 'amd64' : cpu;
  const pkg =
    os === 'windows'
      ? 'node-win'
      : os === 'darwin' && arch === 'arm64'
        ? 'node-bin-darwin'
        : 'node-' + os;
  const binary = resolve(
    '../build/agent-runtime/node_modules',
    pkg + '-' + cpu,
    'bin',
    os === 'windows' ? 'node.exe' : 'node',
  );
  const runtime = await readFile(binary);
  await writeFile(resolve(dir, '../runtime', arch, os + '.gz'), gzipSync(runtime, { level: 1 }));
}
await build({
  configFile: false,
  // Bundle only the reviewed Pi extension. The SDK barrel also imports local
  // shell tools, package installers and CLI startup code.
  resolve: {
    alias: {
      'termquay:pi-tool-search': fileURLToPath(
        new URL(
          './extensions/tool-search/index.js',
          import.meta.resolve('@earendil-works/pi-coding-agent'),
        ),
      ),
    },
  },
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
