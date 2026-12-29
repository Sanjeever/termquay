import SelectControl from '../../components/SelectControl';
import { useEffect } from 'react';
import { darkSchemes, lightSchemes, schemeNames, schemes } from './schemes';
import { t as translate } from '../../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import { Button, Switch } from '../../components/ui';
import { useAppearance } from './AppearanceProvider';
import {
  defaultAppearance,
  monospaceFont,
  terminalPalettes,
  terminalTheme,
  uiZoomLevels,
  type Appearance,
} from './appearance';

function SchemePicker() {
  const { appearance, dark, previewScheme, update } = useAppearance();
  const active = dark ? appearance.darkScheme : appearance.lightScheme;
  useEffect(() => () => previewScheme(), [dark, previewScheme]);
  return (
    <fieldset className="scheme-picker">
      <legend>{translate('settings:workbenchPalette')}</legend>
      <div>
        {(dark ? darkSchemes : lightSchemes).map((key) => {
          const palette = key === 'termquay' ? undefined : schemes[key];
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active === key}
              onMouseEnter={() => previewScheme(key)}
              onMouseLeave={() => previewScheme()}
              onFocus={() => previewScheme(key)}
              onBlur={() => previewScheme()}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  previewScheme();
                }
              }}
              onClick={() => {
                previewScheme();
                if (dark && key !== 'latte' && key !== 'gruvbox-light')
                  update({ ...appearance, darkScheme: key });
                else if (key === 'latte' || key === 'termquay' || key === 'gruvbox-light')
                  update({ ...appearance, lightScheme: key });
              }}
            >
              <span
                aria-hidden="true"
                style={{ background: palette?.surface ?? (dark ? '#181b1f' : '#ffffff') }}
              >
                {[
                  palette?.accent ?? (dark ? '#70b8ff' : '#0068d6'),
                  palette?.green ?? (dark ? '#62c28b' : '#087a45'),
                  palette?.yellow ?? (dark ? '#ffb224' : '#985200'),
                ].map((color, i) => (
                  <i key={i} style={{ background: color }} />
                ))}
              </span>
              {schemeNames[key]}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function ThemePicker() {
  const { appearance, update } = useAppearance();
  return (
    <fieldset className="theme-picker">
      <legend>{translate('settings:theme')}</legend>
      <div className="theme-picker__options">
        {(['system', 'light', 'dark'] as const).map((theme) => (
          <label key={theme} className="theme-picker__option">
            <input
              type="radio"
              name="appearance-theme"
              value={theme}
              checked={appearance.theme === theme}
              onChange={() => update({ ...appearance, theme })}
            />
            <span className="theme-picker__preview" data-theme={theme} aria-hidden="true">
              <svg viewBox="0 0 160 72" fill="none" stroke="currentColor" strokeLinecap="round">
                <path d="M0 14h160M40 14v58" opacity=".18" />
                <path d="M9 7h1m6 0h1m6 0h1M9 26h22M9 36h16M9 46h20" opacity=".4" strokeWidth="3" />
                <path d="m53 26 4 4-4 4m8 0h5" strokeWidth="2" />
                <path d="M74 30h44M53 44h77M53 54h50" opacity=".55" strokeWidth="3" />
              </svg>
            </span>
            {theme === 'system'
              ? translate('settings:followSystem')
              : theme === 'light'
                ? translate('settings:light')
                : translate('settings:dark')}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function AppearanceSettings({
  fontSize,
  onFontSize,
  section = 'appearance',
}: {
  fontSize: number;
  onFontSize(value: number): void;
  section?: 'appearance' | 'terminal';
}) {
  useTranslation();
  const { appearance, dark, scheme, error, update } = useAppearance();
  const colors = terminalTheme(appearance.terminalPalette, dark, scheme);
  return (
    <div className="settings-section">
      <h2>
        {section === 'appearance'
          ? translate('settings:appearance')
          : translate('settings:terminalAndEditor')}
      </h2>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {section === 'appearance' ? (
        <div className="settings-group">
          <ThemePicker />
          <SchemePicker />
          <div className="settings-row">
            <label htmlFor="appearance-language">{translate('language')}</label>
            <SelectControl
              id="appearance-language"
              value={appearance.language}
              onChange={(event) =>
                update({ ...appearance, language: event.target.value as Appearance['language'] })
              }
            >
              <option value="auto">{translate('system')}</option>
              <option value="zh-CN">简体中文</option>
              <option value="en">English</option>
            </SelectControl>
          </div>
          <div className="settings-row">
            <label htmlFor="appearance-ui-font">{translate('settings:interfaceFont')}</label>
            <SelectControl
              id="appearance-ui-font"
              value={appearance.uiFont}
              onChange={(e) =>
                update({ ...appearance, uiFont: e.target.value as Appearance['uiFont'] })
              }
            >
              <option value="geist">Geist</option>
              <option value="system">{translate('settings:systemDefault')}</option>
              <option value="yahei">{translate('settings:microsoftYaHei')}</option>
              <option value="pingfang">{translate('settings:pingFangSC')}</option>
            </SelectControl>
          </div>
          <div className="settings-row">
            <label htmlFor="appearance-ui-zoom">{translate('settings:interfaceZoom')}</label>
            <SelectControl
              id="appearance-ui-zoom"
              value={String(appearance.uiZoom)}
              onChange={(event) => update({ ...appearance, uiZoom: Number(event.target.value) })}
            >
              {uiZoomLevels.map((zoom) => (
                <option key={zoom} value={String(zoom)}>{`${Math.round(zoom * 100)}%`}</option>
              ))}
            </SelectControl>
          </div>
        </div>
      ) : (
        <>
          <div className="settings-group">
            <div className="settings-row">
              <label htmlFor="appearance-mono-font">{translate('settings:monospaceFont')}</label>
              <SelectControl
                id="appearance-mono-font"
                title={translate('settings:usesLocalFontsWithFallbacksForFontsThat')}
                value={appearance.monoFont}
                onChange={(e) =>
                  update({ ...appearance, monoFont: e.target.value as Appearance['monoFont'] })
                }
              >
                <option value="geist">Geist Mono</option>
                <option value="system">{translate('settings:systemMonospace')}</option>
                <option value="cascadia">Cascadia Mono</option>
                <option value="consolas">Consolas</option>
                <option value="jetbrains">JetBrains Mono</option>
                <option value="custom">{translate('settings:customFont')}</option>
              </SelectControl>
            </div>
            <div className="settings-row">
              <label htmlFor="local-file-editor">{translate('settings:localFileEditor')}</label>
              <SelectControl
                id="local-file-editor"
                value={appearance.localEditor}
                onChange={(event) =>
                  update({
                    ...appearance,
                    localEditor: event.target.value as Appearance['localEditor'],
                  })
                }
              >
                <option value="vscode">Visual Studio Code</option>
                <option value="vscode-insiders">Visual Studio Code Insiders</option>
              </SelectControl>
            </div>
            {appearance.monoFont === 'custom' && (
              <div className="settings-row">
                <label htmlFor="appearance-custom-mono-font">
                  {translate('settings:fontFamily')}
                </label>
                <input
                  id="appearance-custom-mono-font"
                  className="settings-font-input"
                  value={appearance.customMonoFont}
                  placeholder="JetBrainsMono Nerd Font Mono"
                  title={translate('settings:installedFontFamily')}
                  spellCheck={false}
                  onChange={(event) =>
                    update({ ...appearance, customMonoFont: event.target.value })
                  }
                />
              </div>
            )}
            <div className="settings-row">
              <label htmlFor="terminal-font-size">{translate('settings:terminalFontSize')}</label>
              <div className="button-row">
                <input
                  id="terminal-font-size"
                  type="range"
                  min="11"
                  max="24"
                  value={fontSize}
                  onChange={(e) => onFontSize(Number(e.target.value))}
                />
                <output htmlFor="terminal-font-size">{fontSize}px</output>
              </div>
            </div>
            <div className="settings-row">
              <label htmlFor="local-terminal-renderer">
                {translate('settings:localTerminalRenderer')}
              </label>
              <SelectControl
                id="local-terminal-renderer"
                value={appearance.localTerminalRenderer}
                onChange={(event) =>
                  update({
                    ...appearance,
                    localTerminalRenderer: event.target
                      .value as Appearance['localTerminalRenderer'],
                  })
                }
              >
                <option value="dom">{translate('settings:basicRenderer')}</option>
                <option value="webgl">WebGL</option>
              </SelectControl>
            </div>
            <div className="settings-row">
              <label htmlFor="terminal-renderer">{translate('settings:terminalRenderer')}</label>
              <SelectControl
                id="terminal-renderer"
                value={appearance.terminalRenderer}
                onChange={(event) =>
                  update({
                    ...appearance,
                    terminalRenderer: event.target.value as Appearance['terminalRenderer'],
                  })
                }
              >
                <option value="dom">{translate('settings:basicRenderer')}</option>
                <option value="webgl">{translate('settings:webGLExperimental')}</option>
              </SelectControl>
            </div>
          </div>
          <div className="settings-group">
            <div className="settings-row">
              <span id="appearance-copy-on-select-label">{translate('settings:copyOnSelect')}</span>
              <Switch
                size="sm"
                aria-labelledby="appearance-copy-on-select-label"
                isSelected={appearance.terminalCopyOnSelect}
                onValueChange={(value) => update({ ...appearance, terminalCopyOnSelect: value })}
              />
            </div>
            <div className="settings-row">
              <label htmlFor="appearance-terminal-palette">
                {translate('settings:terminalColors')}
              </label>
              <SelectControl
                id="appearance-terminal-palette"
                value={appearance.terminalPalette}
                onChange={(e) =>
                  update({
                    ...appearance,
                    terminalPalette: e.target.value as Appearance['terminalPalette'],
                  })
                }
              >
                {Object.entries(terminalPalettes).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </SelectControl>
            </div>
            <div className="settings-row">
              <span id="appearance-highlight-label">
                {translate('settings:logLevelHighlighting')}
              </span>
              <Switch
                size="sm"
                aria-labelledby="appearance-highlight-label"
                isSelected={appearance.terminalLogHighlight}
                onValueChange={(value) => update({ ...appearance, terminalLogHighlight: value })}
              />
            </div>
          </div>
          <pre
            className="terminal-preview"
            aria-label={translate('settings:terminalColorPreview')}
            style={{
              fontSize,
              fontFamily: monospaceFont(appearance),
              background: colors.background,
              color: colors.foreground,
            }}
          >
            <span style={{ color: colors.green }}>user@server</span>
            {':~$ '}
            <span style={{ color: colors.blue }}>tail -f app.log</span>
            {'\n'}
            <span style={{ color: appearance.terminalLogHighlight ? colors.cyan : undefined }}>
              INFO
            </span>
            {translate('settings:serviceStarted')}
            <span style={{ color: appearance.terminalLogHighlight ? colors.yellow : undefined }}>
              WARN
            </span>
            {translate('settings:responseTimedOut')}
            <span style={{ color: appearance.terminalLogHighlight ? colors.red : undefined }}>
              ERROR
            </span>
            {translate('settings:connectionFailed')}
          </pre>
        </>
      )}
      <Button
        size="sm"
        variant="light"
        onPress={() => {
          if (section === 'appearance')
            update({
              ...appearance,
              theme: defaultAppearance.theme,
              darkScheme: defaultAppearance.darkScheme,
              lightScheme: defaultAppearance.lightScheme,
              uiFont: defaultAppearance.uiFont,
              uiZoom: defaultAppearance.uiZoom,
            });
          else {
            update({
              ...appearance,
              monoFont: defaultAppearance.monoFont,
              customMonoFont: defaultAppearance.customMonoFont,
              terminalPalette: defaultAppearance.terminalPalette,
              terminalLogHighlight: defaultAppearance.terminalLogHighlight,
              terminalCopyOnSelect: defaultAppearance.terminalCopyOnSelect,
              terminalRenderer: defaultAppearance.terminalRenderer,
              localTerminalRenderer: defaultAppearance.localTerminalRenderer,
              localEditor: defaultAppearance.localEditor,
            });
            onFontSize(14);
          }
        }}
      >
        {translate('settings:restoreDefaults')}
      </Button>
    </div>
  );
}
