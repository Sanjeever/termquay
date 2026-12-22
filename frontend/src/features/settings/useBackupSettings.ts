import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ExportLocalSnapshot,
  GetBackupCoverage,
  GetBackupSettings,
  SaveBackupSettings,
  SavePortableUI,
  SetAutomaticBackupEnabled,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  BackupCoverage,
  BackupSelection,
  BackupSettings as BackupPreferences,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import type { WebDAVOptions } from '../../../bindings/github.com/Sanjeever/termquay/internal/backup/models';
import type { Connection } from '../../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import { capturePortableUI } from './portable';
import type useAutomaticBackup from './useAutomaticBackup';
import { workflowBackupSelection } from './backupContent';

export default function useBackupSettings({
  onRestore,
  onEditConnection,
  connections,
  automaticBackup,
}: {
  onRestore(): void;
  onEditConnection(id: string): void;
  connections: Connection[];
  automaticBackup: ReturnType<typeof useAutomaticBackup>;
}) {
  useTranslation();
  const [preferences, setPreferences] = useState<BackupPreferences>();
  const [coverage, setCoverage] = useState<BackupCoverage[]>([]);
  const [locationEditing, setLocationEditing] = useState(false);
  const [backupEditing, setBackupEditing] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [newConfiguration, setNewConfiguration] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<{ area: string; message: unknown }>();
  const [restoring, setRestoring] = useState<string>();
  const [historyRevision, setHistoryRevision] = useState(0);
  const [allConnections, setAllConnections] = useState(true);
  const [connectionIDs, setConnectionIDs] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const localForm = useRef<HTMLFormElement>(null);
  const mounted = useRef(true);
  const [loadRevision, setLoadRevision] = useState(0);
  const refreshAutomaticBackup = automaticBackup.refresh;

  useEffect(() => {
    mounted.current = true;
    const request = GetBackupSettings();
    request
      .then((value) => {
        if (mounted.current) {
          setPreferences(value);
          setNewConfiguration(!value.configured);
          setLocationEditing(!value.configured);
          setBackupEditing(!value.recovery_saved);
          void refreshAutomaticBackup();
        }
      })
      .catch((error) => {
        if (mounted.current) setError({ area: 'location', message: error });
      });
    return () => {
      mounted.current = false;
      request.cancel();
    };
  }, [loadRevision, refreshAutomaticBackup]);
  useEffect(() => {
    let disposed = false;
    const request = GetBackupCoverage();
    request
      .then((value) => {
        if (!disposed) setCoverage(value || []);
      })
      .catch((error) => {
        if (!disposed) setError({ area: 'backup', message: error });
      });
    return () => {
      disposed = true;
      request.cancel();
    };
  }, [connections]);

  async function run(area: string, task: () => Promise<void>) {
    if (busy) return;
    setBusy(area);
    setError(undefined);
    try {
      await task();
    } catch (error) {
      if (mounted.current) {
        setError({ area, message: error });
        if (area === 'backup') await automaticBackup.refresh();
      }
    } finally {
      if (mounted.current) setBusy('');
    }
  }
  async function refreshPreferences() {
    const value = await GetBackupSettings();
    if (mounted.current) setPreferences(value);
    await automaticBackup.refresh();
  }
  function options(): WebDAVOptions {
    return {
      url: preferences!.url,
      username: preferences!.username,
      directory: preferences!.directory,
      password: '',
    };
  }
  async function saveLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const target: WebDAVOptions = {
      url: String(data.get('url')).trim(),
      username: String(data.get('username')),
      directory: String(data.get('directory')).trim(),
      password: String(data.get('password') || ''),
    };
    await run('location', async () => {
      await SaveBackupSettings(target, '', preferences!.device_name, preferences!.selection);
      await refreshPreferences();
      setLocationEditing(false);
      setChecked(false);
      setHistoryRevision((value) => value + 1);
    });
    target.password = '';
  }
  async function saveBackup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await run('backup', async () => {
      const password = String(data.get('recovery') || '');
      if (password && password !== String(data.get('confirmation') || ''))
        throw uiMessage('settings:backupPasswordsDoNotMatch');
      const selection: BackupSelection = {
        connection_ids: [],
        credentials: data.get('credentials') === 'on',
        snippets: data.get('snippets') === 'on',
        settings: data.get('settings') === 'on',
        ...workflowBackupSelection(data),
      };
      const enableAutomatic = !preferences!.recovery_saved && data.get('automatic') === 'on';
      if (selection.settings) await SavePortableUI(capturePortableUI());
      await SaveBackupSettings(options(), password, String(data.get('device_name')), selection);
      await refreshPreferences();
      setBackupEditing(false);
      setChangingPassword(false);
      setHistoryRevision((value) => value + 1);
      if (enableAutomatic) {
        await SetAutomaticBackupEnabled(true);
        await automaticBackup.refresh();
      }
    });
    data.set('recovery', '');
    data.set('confirmation', '');
  }
  async function exportFile() {
    const form = localForm.current;
    if (!form || !form.reportValidity()) return;
    const data = new FormData(form);
    await run('files', async () => {
      if (!allConnections && !connectionIDs.length)
        throw uiMessage('settings:selectConnectionsToExport');
      const selection: BackupSelection = {
        connection_ids: allConnections ? [] : connectionIDs,
        credentials: data.get('credentials') === 'on',
        snippets: data.get('snippets') === 'on',
        settings: data.get('settings') === 'on',
        ...workflowBackupSelection(data),
      };
      if (selection.settings) await SavePortableUI(capturePortableUI());
      await ExportLocalSnapshot(String(data.get('password') || ''), selection);
    });
    const password = form.elements.namedItem('password') as HTMLInputElement;
    password.value = '';
  }
  const status = automaticBackup.status;
  const automaticLabel = status?.running
    ? translate('settings:backingUp')
    : status?.pending
      ? translate('settings:waitingForBackup')
      : status?.enabled
        ? translate('settings:enabled')
        : translate('settings:paused');
  return {
    onRestore,
    onEditConnection,
    connections,
    automaticBackup,
    preferences,
    coverage,
    locationEditing,
    setLocationEditing,
    backupEditing,
    setBackupEditing,
    changingPassword,
    setChangingPassword,
    newConfiguration,
    checked,
    setChecked,
    busy,
    error,
    setError,
    restoring,
    setRestoring,
    historyRevision,
    setHistoryRevision,
    allConnections,
    setAllConnections,
    connectionIDs,
    setConnectionIDs,
    search,
    setSearch,
    localForm,
    setLoadRevision,
    run,
    saveLocation,
    saveBackup,
    exportFile,
    status,
    automaticLabel,
  };
}
