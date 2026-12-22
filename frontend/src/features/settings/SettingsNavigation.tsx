import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n';
import { Input } from '../../components/ui';
import Icon from '../../components/Icon';

function categories() {
  return [
    [
      'appearance',
      t('settings:appearance'),
      'settings',
      [
        t('language'),
        t('settings:theme'),
        t('settings:accentColor'),
        t('settings:interfaceFont'),
        t('settings:interfaceZoom'),
        t('settings:compactSSH'),
        t('settings:demoMode'),
      ],
    ],
    [
      'terminal',
      t('settings:terminalAndEditor'),
      'terminal',
      [
        t('settings:monospaceFont'),
        t('settings:terminalFontSize'),
        t('settings:terminalRenderer'),
        t('settings:localTerminalRenderer'),
        t('settings:terminalColors'),
        t('settings:copyOnSelect'),
        t('settings:localFileEditor'),
        t('settings:logLevelHighlighting'),
        'WebGL',
      ],
    ],
    ['keyboard', t('settings:keyboardShortcuts'), 'list', ['WezTerm']],
    ['snippets', t('settings:commandSnippets'), 'code', []],
    [
      'credentials',
      t('settings:credentials2'),
      'eyeOff',
      [
        t('settings:masterPassword'),
        t('settings:privateKey'),
        t('settings:storageProtection'),
        t('settings:lockWhenIdle'),
        t('settings:lockOnSystemLockOrSleep'),
      ],
    ],
    ['recovery', t('settings:localDraftRecovery'), 'undo', [t('settings:localDrafts')]],
    [
      'trust',
      t('settings:identityTrust'),
      'connections',
      [t('settings:importHostFingerprints'), 'known_hosts'],
    ],
    [
      'ai',
      t('settings:aIAssistant'),
      'sparkles',
      [t('settings:modelName'), t('settings:modelTimeoutMinutes')],
    ],
    ['cli', t('settings:localCLI'), 'console', []],
    [
      'backup',
      t('settings:backupAndRestore'),
      'transfer',
      [
        t('settings:automaticBackup'),
        t('settings:webDAVURL'),
        t('settings:backupDirectory'),
        t('settings:restoreFromFile'),
        t('settings:backupEncryptionPassword'),
      ],
    ],
    [
      'about',
      t('settings:about'),
      'desktop',
      [t('settings:automaticallyCheckForUpdates'), t('settings:openSourceLicenses')],
    ],
  ] as const;
}

export default function SettingsNavigation({
  section,
  onSelect,
  demo = false,
}: {
  section: string;
  onSelect(section: string): void;
  demo?: boolean;
}) {
  useTranslation();
  const [query, setQuery] = useState('');
  const navigation = useRef<HTMLElement>(null);
  const term = query.trim().toLowerCase();
  const results = categories().filter(
    ([id, label, , topics]) =>
      (!demo || id === 'appearance' || id === 'terminal') &&
      [label, ...topics].some((value) => value.toLowerCase().includes(term)),
  );
  const search = t('settings:searchSettings');
  return (
    <>
      <Input
        className="settings-search"
        aria-label={search}
        placeholder={search}
        startContent={<Icon name="search" width="14" />}
        value={query}
        onValueChange={setQuery}
        isClearable
        onClear={() => setQuery('')}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' && query) {
            event.stopPropagation();
            setQuery('');
          } else if ((event.key === 'Enter' || event.key === 'ArrowDown') && results.length) {
            event.preventDefault();
            navigation.current?.querySelector('button')?.focus();
            if (event.key === 'Enter') onSelect(results[0][0]);
          }
        }}
      />
      <nav
        ref={navigation}
        className="settings-navigation"
        aria-label={t('settings:settingsCategories')}
        onKeyDown={(event) => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
          const index = buttons.findIndex((button) => button === event.target);
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
          buttons[next]?.focus();
          buttons[next]?.click();
        }}
      >
        {!results.length && <p role="status">{t('settings:noMatchingSettings')}</p>}
        {results.map(([id, label, icon, topics]) => {
          const match =
            term && !label.toLowerCase().includes(term)
              ? topics.find((topic) => topic.toLowerCase().includes(term))
              : undefined;
          return (
            <button
              key={id}
              className={section === id ? 'selected' : ''}
              data-section={id}
              aria-label={match ? `${label} ${match}` : label}
              aria-current={section === id ? 'page' : undefined}
              onClick={() => onSelect(id)}
            >
              <Icon name={icon} width="16" />
              <span>
                {label}
                {match && <small>{match}</small>}
              </span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
