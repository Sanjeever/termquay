import { t as translate } from '../../i18n/index.ts';
export const workflowBackupOptions = [
  {
    field: 'tunnels',
    key: 'tunnel_presets',
    get label() {
      return translate('settings:tunnelPresets');
    },
  },
  {
    field: 'preferences',
    key: 'connection_preferences',
    get label() {
      return translate('settings:bookmarksAndConnectionPreferences');
    },
  },
  {
    field: 'log_rules',
    key: 'log_view_presets',
    get label() {
      return translate('settings:logFiltersAndHighlightingRules');
    },
  },
] as const;

export function backupSettingNames(): Record<string, string> {
  return {
    command_tasks: translate('settings:multiHostTasks'),
    workspace_sets: translate('settings:namedWorkingSets'),
    sync_presets: translate('settings:directorySyncPresets'),
    get snippets() {
      return translate('settings:commandSnippets');
    },
    get appearance() {
      return translate('settings:appearance');
    },
    get shortcuts() {
      return translate('settings:keyboardShortcuts');
    },
    ...Object.fromEntries(workflowBackupOptions.map((option) => [option.key, option.label])),
  };
}

export function workflowBackupSelection(data: FormData) {
  return {
    tunnels: data.get('tunnels') === 'on',
    preferences: data.get('preferences') === 'on',
    log_rules: data.get('log_rules') === 'on',
  };
}
