import { useRef, useState } from 'react';
import {
  DatabaseBackup,
  Keyboard,
  Settings2,
  ShieldCheck,
  Sparkles,
  SquareTerminal,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n';
import { Input } from '../../components/ui';
import Icon from '../../components/Icon';

function pages() {
  return [
    [
      'appearance',
      t('settings:appearance'),
      [
        t('language'),
        t('settings:theme'),
        t('settings:interfaceFont'),
        t('settings:interfaceZoom'),
      ],
    ],
    [
      'terminal',
      t('settings:terminalAndEditor'),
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
    ['keyboard', t('settings:keyboardShortcuts'), ['WezTerm']],
    ['snippets', t('settings:commandSnippets'), []],
    [
      'credentials',
      t('settings:credentials2'),
      [
        t('settings:masterPassword'),
        t('settings:privateKey'),
        t('settings:storageProtection'),
        t('settings:lockWhenIdle'),
        t('settings:lockOnSystemLockOrSleep'),
      ],
    ],
    ['recovery', t('settings:localDraftRecovery'), [t('settings:localDrafts')]],
    ['trust', t('settings:identityTrust'), [t('settings:importHostFingerprints'), 'known_hosts']],
    ['ai', t('settings:aIAssistant'), [t('settings:modelName'), t('settings:modelTimeoutMinutes')]],
    ['cli', t('settings:localCLI'), []],
    [
      'backup',
      t('settings:backupAndRestore'),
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
      [t('settings:automaticallyCheckForUpdates'), t('settings:openSourceLicenses')],
    ],
  ] as const;
}

function groups() {
  return [
    { label: t('settings:general'), icon: Settings2, ids: ['appearance', 'about'] },
    { label: t('settings:terminalCategory'), icon: SquareTerminal, ids: ['terminal', 'snippets'] },
    { label: t('settings:keyboardShortcuts'), icon: Keyboard, ids: ['keyboard'] },
    { label: t('settings:aIAssistant'), icon: Sparkles, ids: ['ai'] },
    { label: t('settings:security'), icon: ShieldCheck, ids: ['credentials', 'trust', 'cli'] },
    { label: t('settings:dataBackup'), icon: DatabaseBackup, ids: ['backup', 'recovery'] },
  ];
}

export function SettingsPages({
  section,
  onSelect,
}: {
  section: string;
  onSelect(section: string): void;
}) {
  useTranslation();
  const group = groups().find((g) => g.ids.includes(section));
  if (!group || group.ids.length < 2) return null;
  const entries = pages();
  return (
    <nav className="settings-pages" aria-label={group.label}>
      {group.ids.map((id) => (
        <button
          key={id}
          aria-current={section === id ? 'page' : undefined}
          onClick={() => onSelect(id)}
        >
          {entries.find((page) => page[0] === id)?.[1]}
        </button>
      ))}
    </nav>
  );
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
  const entries = pages();
  const results = groups().flatMap(({ label, ids, icon }) => {
    const options = entries.filter(
      ([id]) => ids.includes(id) && (!demo || id === 'appearance' || id === 'terminal'),
    );
    if (!options.length) return [];
    const byTitle = label.toLowerCase().includes(term);
    const entry = byTitle
      ? options[0]
      : options.find(([, name, topics]) =>
          [name, ...topics].some((value) => value.toLowerCase().includes(term)),
        );
    if (!entry) return [];
    const [id, name, topics] = entry;
    const match = byTitle
      ? undefined
      : [name, ...topics].find((topic) => topic.toLowerCase().includes(term));
    return [{ id, label, icon, match, selected: ids.includes(section) }];
  });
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
            if (event.key === 'Enter') onSelect(results[0].id);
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
        {results.map(({ id, label, icon: Glyph, match, selected }) => {
          return (
            <button
              key={id}
              className={selected ? 'selected' : ''}
              data-section={id}
              aria-label={match ? `${label} ${match}` : label}
              aria-current={selected ? 'page' : undefined}
              onClick={() => onSelect(id)}
            >
              <Glyph size={16} strokeWidth={1.75} aria-hidden="true" />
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
