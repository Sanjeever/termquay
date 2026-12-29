import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import type { LanguagePreference } from '../../i18n/language';
import { darkSchemes, lightSchemes, schemes, type Scheme } from './schemes';
export const appearanceKey = 'termquay.appearance';
export const terminalPalettes = {
  get theme() {
    return translate('settings:followTheme');
  },
  get dark() {
    return translate('settings:classicDark');
  },
  get light() {
    return translate('settings:lightPaper');
  },
  'one-dark': 'One Dark',
  'tokyo-night': 'Tokyo Night',
};
export const uiZoomLevels = [1, 1.1, 1.25, 1.5, 1.75, 2];
export type Appearance = {
  language: LanguagePreference;
  theme: 'dark' | 'light' | 'system';
  /** Workbench palette for each resolved system mode. */
  darkScheme: (typeof darkSchemes)[number];
  lightScheme: (typeof lightSchemes)[number];
  uiFont: 'geist' | 'system' | 'yahei' | 'pingfang';
  uiZoom: number;
  monoFont: 'geist' | 'system' | 'cascadia' | 'consolas' | 'jetbrains' | 'custom';
  customMonoFont: string;
  terminalPalette: keyof typeof terminalPalettes;
  terminalLogHighlight: boolean;
  terminalCopyOnSelect: boolean;
  terminalRenderer: 'dom' | 'webgl';
  localTerminalRenderer: 'dom' | 'webgl';
  localEditor: 'vscode' | 'vscode-insiders';
};
export const defaultAppearance: Appearance = {
  language: 'auto',
  theme: 'system',
  darkScheme: 'termquay',
  lightScheme: 'termquay',
  uiFont: 'geist',
  uiZoom: 1,
  monoFont: 'geist',
  customMonoFont: '',
  terminalPalette: 'theme',
  terminalLogHighlight: true,
  terminalCopyOnSelect: false,
  terminalRenderer: 'dom',
  localTerminalRenderer: 'webgl',
  localEditor: 'vscode',
};
export const uiFonts = {
  geist: '"Geist Variable", "Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif',
  system:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif',
  yahei: '"Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
  pingfang: '"PingFang SC", -apple-system, sans-serif',
};
const cjkFontFallbacks =
  '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans Mono CJK SC", "Noto Sans CJK SC"';
export const monoFonts = {
  geist: `"Geist Mono Variable", "Cascadia Mono", "SFMono-Regular", Consolas, ${cjkFontFallbacks}, monospace`,
  system: `"Cascadia Mono", "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", ${cjkFontFallbacks}, monospace`,
  cascadia: `"Cascadia Mono", "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", ${cjkFontFallbacks}, monospace`,
  consolas: `Consolas, "SFMono-Regular", Menlo, Monaco, "Liberation Mono", ${cjkFontFallbacks}, monospace`,
  jetbrains: `"JetBrains Mono", "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", ${cjkFontFallbacks}, monospace`,
};

export function monospaceFont(appearance: Appearance): string {
  if (appearance.monoFont !== 'custom') return monoFonts[appearance.monoFont];
  const family = appearance.customMonoFont.trim();
  return family ? `"${family.replace(/["\\]/g, '\\$&')}", ${monoFonts.system}` : monoFonts.system;
}

export function parseAppearance(value: string | null): Appearance {
  if (!value) return { ...defaultAppearance };
  const settings = JSON.parse(value);
  if (
    !settings ||
    !['dark', 'light', 'system'].includes(settings.theme) ||
    (settings.darkScheme !== undefined && !darkSchemes.includes(settings.darkScheme)) ||
    (settings.lightScheme !== undefined && !lightSchemes.includes(settings.lightScheme)) ||
    !Object.prototype.hasOwnProperty.call(uiFonts, settings.uiFont) ||
    (settings.monoFont !== 'custom' &&
      !Object.prototype.hasOwnProperty.call(monoFonts, settings.monoFont)) ||
    (settings.customMonoFont !== undefined && typeof settings.customMonoFont !== 'string') ||
    !Object.prototype.hasOwnProperty.call(terminalPalettes, settings.terminalPalette) ||
    (settings.terminalLogHighlight !== undefined &&
      typeof settings.terminalLogHighlight !== 'boolean') ||
    (settings.terminalCopyOnSelect !== undefined &&
      typeof settings.terminalCopyOnSelect !== 'boolean')
  )
    throw uiMessage('settings:invalidAppearanceSettingsResetThem');
  if (settings.uiZoom !== undefined && !uiZoomLevels.includes(settings.uiZoom))
    throw uiMessage('settings:invalidInterfaceZoomSettings');
  if (
    settings.terminalRenderer !== undefined &&
    !['dom', 'webgl'].includes(settings.terminalRenderer)
  )
    throw uiMessage('settings:invalidTerminalRendererSettings');
  if (
    settings.localTerminalRenderer !== undefined &&
    !['dom', 'webgl'].includes(settings.localTerminalRenderer)
  )
    throw uiMessage('settings:invalidTerminalRendererSettings');
  if (settings.language !== undefined && !['auto', 'zh-CN', 'en'].includes(settings.language))
    throw uiMessage('invalidLanguage');
  if (
    settings.localEditor !== undefined &&
    !['vscode', 'vscode-insiders'].includes(settings.localEditor)
  )
    throw uiMessage('settings:invalidLocalEditor');
  return {
    language: settings.language ?? 'auto',
    theme: settings.theme,
    darkScheme: settings.darkScheme ?? defaultAppearance.darkScheme,
    lightScheme: settings.lightScheme ?? defaultAppearance.lightScheme,
    uiFont: settings.uiFont,
    uiZoom: settings.uiZoom ?? defaultAppearance.uiZoom,
    monoFont: settings.monoFont,
    customMonoFont: settings.customMonoFont ?? defaultAppearance.customMonoFont,
    terminalPalette: settings.terminalPalette,
    terminalLogHighlight: settings.terminalLogHighlight ?? defaultAppearance.terminalLogHighlight,
    terminalCopyOnSelect: settings.terminalCopyOnSelect ?? defaultAppearance.terminalCopyOnSelect,
    terminalRenderer: settings.terminalRenderer ?? defaultAppearance.terminalRenderer,
    localTerminalRenderer:
      settings.localTerminalRenderer ?? defaultAppearance.localTerminalRenderer,
    localEditor: settings.localEditor ?? defaultAppearance.localEditor,
  };
}

export function terminalTheme(
  palette: Appearance['terminalPalette'],
  dark: boolean,
  scheme: Scheme = 'termquay',
) {
  const base = baseTerminalTheme(palette, dark);
  if (palette !== 'theme' || scheme === 'termquay') return base;
  const p = schemes[scheme];
  return {
    ...base,
    background: p.surface,
    foreground: p.text,
    cursor: p.accent,
    selectionBackground: dark ? '#41516b' : '#c1d2ea',
    black: dark ? p.frame : p.text,
    white: dark ? p.text : p.muted,
    red: p.red,
    green: p.green,
    yellow: p.yellow,
    blue: p.blue,
    magenta: p.magenta,
    cyan: p.cyan,
    brightRed: p.red,
    brightGreen: p.green,
    brightYellow: p.yellow,
    brightBlue: p.blue,
    brightMagenta: p.magenta,
    brightCyan: p.cyan,
  };
}

function baseTerminalTheme(palette: Appearance['terminalPalette'], dark: boolean) {
  if (palette === 'one-dark')
    return {
      background: '#282c34',
      foreground: '#abb2bf',
      cursor: '#61afef',
      selectionBackground: '#3e4451',
      black: '#282c34',
      red: '#e06c75',
      green: '#98c379',
      yellow: '#e5c07b',
      blue: '#61afef',
      magenta: '#c678dd',
      cyan: '#56b6c2',
      white: '#abb2bf',
      brightBlack: '#7f848e',
      brightRed: '#f08c95',
      brightGreen: '#b4d88e',
      brightYellow: '#f0d399',
      brightBlue: '#82c7f5',
      brightMagenta: '#d89af0',
      brightCyan: '#79cdd7',
      brightWhite: '#ffffff',
    };
  if (palette === 'tokyo-night')
    return {
      background: '#1a1b26',
      foreground: '#c0caf5',
      cursor: '#c0caf5',
      selectionBackground: '#33467c',
      black: '#15161e',
      red: '#f7768e',
      green: '#9ece6a',
      yellow: '#e0af68',
      blue: '#7aa2f7',
      magenta: '#bb9af7',
      cyan: '#7dcfff',
      white: '#a9b1d6',
      brightBlack: '#737aa2',
      brightRed: '#ff9eaf',
      brightGreen: '#b9e38b',
      brightYellow: '#f0c98a',
      brightBlue: '#9bbcff',
      brightMagenta: '#d1b7ff',
      brightCyan: '#a4e1ff',
      brightWhite: '#c0caf5',
    };
  const useDark = palette === 'theme' ? dark : palette === 'dark';
  return useDark
    ? {
        background: palette === 'theme' ? '#181b1f' : '#101113',
        foreground: palette === 'theme' ? '#e2e6ea' : '#e6e7ea',
        cursor: palette === 'theme' ? '#e2e6ea' : '#91aeff',
        selectionBackground: palette === 'theme' ? '#153a61' : '#29395a',
        black: '#282c34',
        red: '#e88b88',
        green: '#8ed6b2',
        yellow: '#e8c484',
        blue: '#8ba7ff',
        magenta: '#cf9fe8',
        cyan: '#7ed1d9',
        white: '#d7dce5',
        brightBlack: '#3a414d',
        brightRed: '#ffaaaa',
        brightGreen: '#b0eacb',
        brightYellow: '#f4d9a5',
        brightBlue: '#b3c5ff',
        brightMagenta: '#e4bcf5',
        brightCyan: '#a6e5ec',
        brightWhite: '#ffffff',
      }
    : {
        background: '#ffffff',
        foreground: palette === 'theme' ? '#171717' : '#202126',
        cursor: palette === 'theme' ? '#171717' : '#365fc7',
        selectionBackground: palette === 'theme' ? '#cce4ff' : '#cedbff',
        black: '#202633',
        red: '#a52131',
        green: '#22613f',
        yellow: '#795400',
        blue: '#3456bc',
        magenta: '#793c94',
        cyan: '#12646c',
        white: '#677183',
        brightBlack: '#555f70',
        brightRed: '#b72b3b',
        brightGreen: '#287047',
        brightYellow: '#856000',
        brightBlue: '#4263c5',
        brightMagenta: '#8847a3',
        brightCyan: '#18747c',
        brightWhite: '#909aac',
      };
}
