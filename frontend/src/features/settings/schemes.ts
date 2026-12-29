export const darkSchemes = [
  'termquay',
  'graphite',
  'nord',
  'tokyo-night',
  'mocha',
  'gruvbox',
] as const;
export const lightSchemes = ['termquay', 'latte', 'gruvbox-light'] as const;
export type Scheme = (typeof darkSchemes)[number] | (typeof lightSchemes)[number];

export const schemeNames = {
  termquay: 'TermQuay',
  graphite: 'Graphite',
  nord: 'Nord',
  'tokyo-night': 'Tokyo Night',
  mocha: 'Catppuccin Mocha',
  gruvbox: 'Gruvbox',
  latte: 'Catppuccin Latte',
  'gruvbox-light': 'Gruvbox Light',
};

// Frame, working surface, text, muted text, accent and the six ANSI hues.
function colors(
  frame: string,
  surface: string,
  text: string,
  muted: string,
  accent: string,
  red: string,
  green: string,
  yellow: string,
  blue: string,
  magenta: string,
  cyan: string,
) {
  return { frame, surface, text, muted, accent, red, green, yellow, blue, magenta, cyan };
}

export const schemes = {
  graphite: colors(
    '#0a0a0a',
    '#111111',
    '#ededed',
    '#a1a1a1',
    '#d4d4d4',
    '#ff8585',
    '#8ed6b2',
    '#e8c484',
    '#8ba7ff',
    '#cf9fe8',
    '#7ed1d9',
  ),
  nord: colors(
    '#242933',
    '#2e3440',
    '#eceff4',
    '#b5bfd0',
    '#88c0d0',
    '#e68b93',
    '#a3be8c',
    '#ebcb8b',
    '#81a1c1',
    '#b48ead',
    '#8fbcbb',
  ),
  'tokyo-night': colors(
    '#15161e',
    '#1a1b26',
    '#c0caf5',
    '#9aa5ce',
    '#7aa2f7',
    '#f7768e',
    '#9ece6a',
    '#e0af68',
    '#7aa2f7',
    '#bb9af7',
    '#7dcfff',
  ),
  mocha: colors(
    '#11111b',
    '#1e1e2e',
    '#cdd6f4',
    '#a6adc8',
    '#cba6f7',
    '#f38ba8',
    '#a6e3a1',
    '#f9e2af',
    '#89b4fa',
    '#cba6f7',
    '#94e2d5',
  ),
  gruvbox: colors(
    '#1d2021',
    '#282828',
    '#ebdbb2',
    '#bdae93',
    '#fabd2f',
    '#fb4934',
    '#b8bb26',
    '#fabd2f',
    '#83a598',
    '#d3869b',
    '#8ec07c',
  ),
  latte: colors(
    '#e6e9ef',
    '#eff1f5',
    '#4c4f69',
    '#636580',
    '#7042b5',
    '#b31d44',
    '#35771a',
    '#946000',
    '#1e60cc',
    '#8839ef',
    '#087579',
  ),
  'gruvbox-light': colors(
    '#ebdbb2',
    '#fbf1c7',
    '#3c3836',
    '#665c54',
    '#924200',
    '#9d0006',
    '#646700',
    '#915600',
    '#075d66',
    '#8f3f71',
    '#386745',
  ),
};

export function applyScheme(root: HTMLElement, scheme: Scheme) {
  root.dataset.scheme = scheme;
  if (scheme === 'termquay') return;
  const p = schemes[scheme];
  const tokens = {
    background: p.frame,
    surface: p.surface,
    text: p.text,
    muted: p.muted,
    primary: p.accent,
    success: p.green,
    warning: p.yellow,
    danger: p.red,
    material: p.surface,
    'scheme-blue': p.blue,
    'scheme-magenta': p.magenta,
    'scheme-cyan': p.cyan,
  };
  for (const [token, color] of Object.entries(tokens))
    root.style.setProperty('--color-' + token, color);
  return () => {
    for (const token of Object.keys(tokens)) root.style.removeProperty('--color-' + token);
  };
}
