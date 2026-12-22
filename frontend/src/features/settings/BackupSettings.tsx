import { t as translate } from '../../i18n/index.ts';
import { errorMessage } from '../../lib/errors.ts';

import BackupRecoverySettings from './BackupRecoverySettings';
import { Button } from '../../components/ui';
import { OpenRestoreBackupDirectory } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import BackupHistory from './BackupHistory';
import RestoreBackupDialog from './RestoreBackupDialog';
import ErrorNotice from '../../components/ErrorNotice';
import BackupLocation from './BackupLocation';
import AutomaticBackupSettings from './AutomaticBackupSettings';
import LocalBackupFiles from './LocalBackupFiles';

import useBackupSettings from './useBackupSettings';
export default function BackupSettings(props: Parameters<typeof useBackupSettings>[0]) {
  const model = useBackupSettings(props);
  const {
    onRestore,
    connections,
    preferences,
    locationEditing,
    busy,
    error,
    setError,
    restoring,
    setRestoring,
    historyRevision,
    setHistoryRevision,
    run,
    status,
  } = model;

  return (
    <section className="settings-panel backup-settings">
      <h2>{translate('settings:backupAndRestore')}</h2>
      <BackupLocation model={model} />

      <AutomaticBackupSettings model={model} />

      {preferences && <BackupRecoverySettings disabled={!!busy} />}
      {preferences?.configured && !locationEditing && (
        <BackupHistory
          key={`${preferences.url}\n${preferences.username}\n${preferences.directory}`}
          deviceID={preferences.device_id}
          deviceName={preferences.device_name}
          recoverySaved={preferences.recovery_saved}
          revision={`${historyRevision}:${status?.last_success || ''}`}
          onRestore={(path) => setRestoring(path)}
        />
      )}

      <LocalBackupFiles model={model} />
      <Button
        className="backup-protection-directory"
        size="sm"
        variant="light"
        isDisabled={!!busy}
        onPress={() =>
          void run('files', async () => {
            await OpenRestoreBackupDirectory();
          })
        }
      >
        {translate('settings:openRecoverySafetyCopyDirectory')}
      </Button>
      <ErrorNotice
        message={error?.area === 'files' ? errorMessage(error.message) : ''}
        onDismiss={() => setError(undefined)}
      />
      {restoring !== undefined && (
        <RestoreBackupDialog
          path={restoring}
          recoverySaved={!!preferences?.recovery_saved}
          hasConnections={!!connections.length}
          onClose={() => setRestoring(undefined)}
          onRestored={() => {
            onRestore();
            setHistoryRevision((value) => value + 1);
          }}
          onError={(message) => setError({ area: 'files', message })}
        />
      )}
    </section>
  );
}
