import { build } from 'vite';
import { loadSkillsFromDir } from '@earendil-works/pi-coding-agent';
import { getBuiltinModels, getBuiltinProviders } from '@earendil-works/pi-ai/providers/all';
import { builtinModules } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdir, mkdtemp, readFile, writeFile, rm, rename } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { constants, zstdCompressSync } from 'node:zlib';
import { resolve } from 'node:path';

// The Go executable embeds a private worker, outside the WebView's asset server.
const dir = resolve('../internal/pi/catalog');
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
const universal = process.argv.includes('--universal');
if (universal && (os !== 'darwin' || process.arch !== 'arm64')) {
  throw new Error('Universal Pi workers require Apple Silicon with Rosetta 2.');
}
const staging = resolve('../.tmp');
await mkdir(staging, { recursive: true });
const scratch = await mkdtemp(resolve(staging, 'pi-aot-'));
try {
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
      outDir: scratch,
      emptyOutDir: false,
      copyPublicDir: false,
      lib: { entry: 'agent/main.ts', formats: ['es'], fileName: () => 'agent.mjs' },
      rolldownOptions: {
        external: [...builtinModules, /^node:/],
        output: { codeSplitting: false },
      },
    },
  });
  for (const cpu of universal ? ['arm64', 'x64'] : [process.arch]) {
    await compile(cpu);
  }
} finally {
  // Windows can briefly hold the new executable open after compilation.
  await rm(scratch, { recursive: true, force: true, maxRetries: os === 'windows' ? 10 : 0 });
}

async function compile(cpu) {
  if (cpu !== 'x64' && cpu !== 'arm64') throw new Error('Unsupported Pi architecture: ' + cpu);
  const arch = cpu === 'x64' ? 'amd64' : 'arm64';
  const suffix = os === 'windows' ? '.exe' : '';
  const compiler = resolve(
    '../build/agent-runtime/node_modules/@oven',
    'bun-' + os + '-' + (cpu === 'arm64' ? 'aarch64' : cpu),
    'bin',
    'bun' + suffix,
  );
  const worker = resolve(scratch, 'pi-' + arch + suffix);
  const options = {
    cwd: scratch,
    windowsHide: true,
    env: { ...process.env, DO_NOT_TRACK: '1', BUN_CONFIG_NO_INSTALL: '1' },
  };
  const platform = execFileSync(
    compiler,
    ['--no-install', '--no-env-file', '-e', 'console.log(process.platform + "/" + process.arch)'],
    options,
  )
    .toString()
    .trim();
  if (platform !== process.platform + '/' + cpu)
    throw new Error('Unexpected Bun compiler platform: ' + platform);
  execFileSync(
    compiler,
    [
      'compile',
      '--no-script',
      '--trim',
      '--minify',
      '--disallow-code-generation-from-strings=strict',
      '--no-compile-autoload-dotenv',
      '--no-compile-autoload-bunfig',
      '--no-compile-autoload-tsconfig',
      '--no-compile-autoload-package-json',
      '--outfile',
      worker,
      './agent.mjs',
    ],
    { ...options, stdio: 'inherit' },
  );
  const bytes = await readFile(worker);
  const packed = zstdCompressSync(bytes, { params: { [constants.ZSTD_c_compressionLevel]: 15 } });
  const destination = resolve(dir, '../workers', arch, os + '.zst');
  const temporary = worker + '.zst';
  await writeFile(temporary, packed);
  await rename(temporary, destination);
  console.log('Pi AOT', platform, bytes.length, 'bytes, compressed', packed.length);
}
