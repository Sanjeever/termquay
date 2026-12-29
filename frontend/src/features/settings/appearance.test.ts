import { test } from 'vitest';
import { strict as assert } from 'node:assert';
import {
  defaultAppearance,
  monoFonts,
  monospaceFont,
  parseAppearance,
  terminalPalettes,
  terminalTheme,
} from './appearance.ts';

test('workbench palettes migrate independently and respect terminal overrides', () => {
  const { darkScheme, lightScheme, ...legacy } = defaultAppearance;
  assert.equal(parseAppearance(JSON.stringify(legacy)).darkScheme, darkScheme);
  assert.equal(parseAppearance(JSON.stringify(legacy)).lightScheme, lightScheme);
  assert.throws(() => parseAppearance(JSON.stringify({ ...legacy, darkScheme: 'latte' })));
  assert.throws(() => parseAppearance(JSON.stringify({ ...legacy, lightScheme: null })));
  assert.equal(terminalTheme('theme', true, 'mocha').background, '#1e1e2e');
  assert.deepEqual(terminalTheme('dark', false, 'latte'), terminalTheme('dark', false));
});

test('Slate drops obsolete overrides and keeps font selections', () => {
  const legacy = { ...defaultAppearance, accent: 'green', compactSSH: true, uiFont: 'system' };
  const migrated = parseAppearance(JSON.stringify(legacy));
  assert.deepEqual(migrated, { ...defaultAppearance, uiFont: 'system' });
  assert.match(monospaceFont(migrated), /Geist Mono/);
  assert.equal(terminalTheme('theme', true).background, '#181b1f');
  assert.equal(terminalTheme('theme', false).background, '#ffffff');
  assert.equal(terminalTheme('dark', false).background, '#101113');
});

test('local editor defaults migrate and invalid editor identifiers are rejected', () => {
  const { localEditor, ...legacy } = defaultAppearance;
  assert.equal(parseAppearance(JSON.stringify(legacy)).localEditor, localEditor);
  assert.equal(
    parseAppearance(JSON.stringify({ ...legacy, localEditor: 'vscode-insiders' })).localEditor,
    'vscode-insiders',
  );
  assert.throws(() => parseAppearance(JSON.stringify({ ...legacy, localEditor: 'https' })));
});

test('外观设置缺省跟随系统，非法值明确拒绝', () => {
  assert.deepEqual(parseAppearance(null), defaultAppearance);
  assert.throws(() => parseAppearance('{'));
  assert.throws(() =>
    parseAppearance(JSON.stringify({ ...defaultAppearance, monoFont: '__proto__' })),
  );
  assert.throws(() => parseAppearance(JSON.stringify({ ...defaultAppearance, theme: 'unknown' })));
  assert.throws(() =>
    parseAppearance(JSON.stringify({ ...defaultAppearance, terminalPalette: '__proto__' })),
  );
  assert.throws(() =>
    parseAppearance(JSON.stringify({ ...defaultAppearance, terminalLogHighlight: 'false' })),
  );
  assert.throws(() => parseAppearance(JSON.stringify({ ...defaultAppearance, uiZoom: 0 })));
  assert.throws(() => parseAppearance(JSON.stringify({ ...defaultAppearance, uiZoom: '1' })));
  assert.throws(() =>
    parseAppearance(JSON.stringify({ ...defaultAppearance, terminalRenderer: 'unknown' })),
  );
  const settings = {
    ...defaultAppearance,
    theme: 'system' as const,
    terminalPalette: 'light' as const,
  };
  assert.deepEqual(parseAppearance(JSON.stringify(settings)), settings);
});

test('legacy appearance defaults to auto and explicit language survives portable serialization', () => {
  const { language, ...legacy } = defaultAppearance;
  assert.equal(parseAppearance(JSON.stringify(legacy)).language, 'auto');
  for (const language of ['auto', 'en', 'zh-CN'] as const)
    assert.equal(parseAppearance(JSON.stringify({ ...legacy, language })).language, language);
  for (const language of ['zh-TW', '', null, 42])
    assert.throws(() => parseAppearance(JSON.stringify({ ...legacy, language })));
});

test('旧外观设置补全日志高亮偏好，关闭后保留选择', () => {
  const { terminalLogHighlight, uiZoom, terminalRenderer, customMonoFont, ...legacy } =
    defaultAppearance;
  assert.deepEqual(parseAppearance(JSON.stringify(legacy)), defaultAppearance);
  const disabled = { ...defaultAppearance, terminalLogHighlight: false };
  assert.deepEqual(parseAppearance(JSON.stringify(disabled)), disabled);
});

test('custom local font families survive serialization and retain monospace fallbacks', () => {
  const custom = {
    ...defaultAppearance,
    monoFont: 'custom' as const,
    customMonoFont: 'JetBrainsMono Nerd Font Mono',
  };
  assert.deepEqual(parseAppearance(JSON.stringify(custom)), custom);
  assert.equal(monospaceFont(custom), `"JetBrainsMono Nerd Font Mono", ${monoFonts.system}`);
  assert.equal(
    monospaceFont({ ...custom, customMonoFont: '  FiraCode Nerd Font Mono  ' }),
    `"FiraCode Nerd Font Mono", ${monoFonts.system}`,
  );
  assert.equal(monospaceFont({ ...custom, customMonoFont: '  ' }), monoFonts.system);
  assert.equal(
    monospaceFont({ ...custom, customMonoFont: 'Font "Mono"' }),
    `"Font \\"Mono\\"", ${monoFonts.system}`,
  );
  for (const monoFont of Object.keys(monoFonts) as (keyof typeof monoFonts)[]) {
    assert.equal(monospaceFont({ ...custom, monoFont }), monoFonts[monoFont]);
  }
  for (const customMonoFont of [null, 42, [], {}])
    assert.throws(() => parseAppearance(JSON.stringify({ ...custom, customMonoFont })));
});

test('copy on selection is opt-in and survives portable serialization', () => {
  const { terminalCopyOnSelect, ...legacy } = defaultAppearance;
  assert.equal(parseAppearance(JSON.stringify(legacy)).terminalCopyOnSelect, false);
  const enabled = { ...defaultAppearance, terminalCopyOnSelect: true };
  assert.deepEqual(parseAppearance(JSON.stringify(enabled)), enabled);
  for (const terminalCopyOnSelect of ['true', null, 1])
    assert.throws(() => parseAppearance(JSON.stringify({ ...legacy, terminalCopyOnSelect })));
});

test('local terminals default to WebGL independently of remote renderer preferences', () => {
  const { localTerminalRenderer, ...legacy } = defaultAppearance;
  assert.equal(parseAppearance(JSON.stringify(legacy)).localTerminalRenderer, 'webgl');
  assert.equal(parseAppearance(JSON.stringify(legacy)).terminalRenderer, 'dom');
  const basic = { ...defaultAppearance, localTerminalRenderer: 'dom' as const };
  assert.deepEqual(parseAppearance(JSON.stringify(basic)), basic);
  for (const localTerminalRenderer of [null, true, '', 'canvas'])
    assert.throws(() => parseAppearance(JSON.stringify({ ...legacy, localTerminalRenderer })));
});

test('终端跟随主题与独立配色都提供完整 ANSI 颜色', () => {
  for (const dark of [false, true]) {
    const fixed = dark ? 'dark' : 'light';
    assert.deepEqual(terminalTheme(fixed, true), terminalTheme(fixed, false));
    const ansi = (theme: ReturnType<typeof terminalTheme>) =>
      Object.entries(theme).filter(
        ([key]) => !['background', 'foreground', 'cursor', 'selectionBackground'].includes(key),
      );
    assert.deepEqual(ansi(terminalTheme('theme', dark)), ansi(terminalTheme(fixed, dark)));
  }
  assert.notEqual(
    terminalTheme('theme', true).background,
    terminalTheme('theme', false).background,
  );
  for (const dark of [true, false])
    assert.equal(Object.keys(terminalTheme('theme', dark)).length, 20);
  for (const palette of Object.keys(terminalPalettes) as (keyof typeof terminalPalettes)[]) {
    const colors = terminalTheme(palette, true);
    assert.equal(Object.keys(colors).length, 20);
    for (const color of Object.values(colors)) assert.match(color, /^#[0-9a-f]{6}$/i);
  }
  assert.notEqual(
    terminalTheme('one-dark', true).background,
    terminalTheme('tokyo-night', true).background,
  );
});
