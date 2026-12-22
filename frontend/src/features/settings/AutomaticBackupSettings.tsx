import type useBackupSettings from './useBackupSettings';

import { t as translate, currentLocale } from '../../i18n/index.ts';
import { errorMessage, eventError } from '../../lib/errors.ts';
import { Button, Input } from '../../components/ui';
import {
  BackupNow,
  SavePortableUI,
  SetAutomaticBackupEnabled,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { capturePortableUI } from './portable';
import ErrorNotice from '../../components/ErrorNotice';
import { workflowBackupOptions } from './backupContent';

export default function AutomaticBackupSettings({
  model,
}: {
  model: ReturnType<typeof useBackupSettings>;
}) {
  const {
    onEditConnection,
    automaticBackup,
    preferences,
    coverage,
    locationEditing,
    backupEditing,
    setBackupEditing,
    changingPassword,
    setChangingPassword,
    newConfiguration,
    busy,
    error,
    setError,
    setHistoryRevision,
    run,
    saveBackup,
    status,
    automaticLabel,
  } = model;

  return (
    <>
      {preferences && (
        <section className="backup-section">
          <div className="backup-section-heading">
            <h3>{translate('settings:thisDeviceSBackup')}</h3>
            {!backupEditing && (
              <Button
                size="sm"
                variant="light"
                isDisabled={!!busy || !preferences.configured}
                onPress={() => setBackupEditing(true)}
              >
                {translate('settings:edit')}
              </Button>
            )}
          </div>
          {backupEditing ? (
            <form onSubmit={(event) => void saveBackup(event)}>
              <Input
                name="device_name"
                label={translate('settings:deviceName')}
                labelPlacement="outside"
                defaultValue={preferences.device_name}
                size="sm"
                maxLength={100}
                isRequired
                isDisabled={!!busy}
              />
              <Input
                name="recovery"
                label={
                  preferences.recovery_saved
                    ? translate('settings:changeBackupEncryptionPassword')
                    : translate('settings:backupEncryptionPassword')
                }
                labelPlacement="outside"
                placeholder={
                  preferences.recovery_saved ? translate('settings:savedLeaveBlankToReuse') : ''
                }
                type="password"
                autoComplete="new-password"
                size="sm"
                isRequired={!preferences.recovery_saved}
                isDisabled={!!busy}
                onValueChange={(value) => setChangingPassword(!!value)}
              />
              {changingPassword && (
                <Input
                  name="confirmation"
                  label={translate('settings:confirmBackupEncryptionPassword')}
                  labelPlacement="outside"
                  type="password"
                  autoComplete="new-password"
                  size="sm"
                  isRequired
                  isDisabled={!!busy}
                />
              )}
              {changingPassword && preferences.recovery_saved && (
                <p className="muted">
                  {translate('settings:olderBackupsStillRequireTheirOriginalPassword')}
                </p>
              )}
              <fieldset className="backup-content-options" disabled={!!busy}>
                <legend>{translate('settings:backupContentsAllConnections')}</legend>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    name="credentials"
                    defaultChecked={preferences.selection.credentials}
                  />
                  {translate('settings:includeSavedPasswordsAndPrivateKeys')}
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    name="snippets"
                    defaultChecked={preferences.selection.snippets}
                  />
                  {translate('settings:commandSnippets')}
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    name="settings"
                    defaultChecked={preferences.selection.settings}
                  />
                  {translate('settings:appearanceAndShortcuts')}
                </label>
                {workflowBackupOptions.map((option) => (
                  <label className="checkbox-label" key={option.field}>
                    <input
                      type="checkbox"
                      name={option.field}
                      defaultChecked={!!preferences.selection[option.field]}
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>
              {!preferences.recovery_saved && (
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    name="automatic"
                    defaultChecked={newConfiguration}
                    disabled={!!busy}
                  />
                  {translate('settings:enableAutomaticBackupsAfterSaving')}
                </label>
              )}
              <div className="button-row">
                <Button
                  size="sm"
                  type="submit"
                  color="primary"
                  isLoading={busy === 'backup'}
                  isDisabled={!!busy || !preferences.configured}
                >
                  {translate('settings:saveBackupSettings')}
                </Button>
                {preferences.recovery_saved && (
                  <Button
                    size="sm"
                    variant="light"
                    isDisabled={!!busy}
                    onPress={() => {
                      setBackupEditing(false);
                      setChangingPassword(false);
                    }}
                  >
                    {translate('settings:cancel')}
                  </Button>
                )}
              </div>
            </form>
          ) : (
            <dl className="backup-location">
              <div>
                <dt>{translate('settings:device2')}</dt>
                <dd>{preferences.device_name}</dd>
              </div>
              <div>
                <dt>{translate('settings:contents')}</dt>
                <dd>
                  {translate('settings:allConnections')}
                  {preferences.selection.credentials
                    ? translate('settings:savedPasswordsAndPrivateKeys')
                    : translate('settings:withoutCredentials')}
                  {preferences.selection.snippets && translate('settings:commandSnippets2')}
                  {preferences.selection.settings && translate('settings:appearanceAndShortcuts2')}
                  {workflowBackupOptions
                    .filter((option) => preferences.selection[option.field])
                    .map((option) => `、${option.label}`)
                    .join('')}
                </dd>
              </div>
            </dl>
          )}
          <div className="backup-automatic-row">
            {(!backupEditing || preferences.recovery_saved) && (
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={translate('settings:automaticBackup')}
                  checked={!!status?.enabled}
                  disabled={
                    !!busy ||
                    !preferences.configured ||
                    !preferences.recovery_saved ||
                    backupEditing ||
                    locationEditing
                  }
                  onChange={(event) => {
                    const enabled = event.target.checked;
                    void run('backup', async () => {
                      await SetAutomaticBackupEnabled(enabled);
                      await automaticBackup.refresh();
                    });
                  }}
                />
                {translate('settings:automaticBackup')}
                <span className="muted">{automaticLabel}</span>
              </label>
            )}
            <Button
              size="sm"
              variant="bordered"
              isLoading={busy === 'backup' || !!status?.running}
              isDisabled={
                !!busy ||
                !!status?.running ||
                !preferences.configured ||
                !preferences.recovery_saved ||
                backupEditing ||
                locationEditing
              }
              onPress={() =>
                void run('backup', async () => {
                  if (preferences.selection.settings) await SavePortableUI(capturePortableUI());
                  await BackupNow();
                  await automaticBackup.refresh();
                  setHistoryRevision((value) => value + 1);
                })
              }
            >
              {errorMessage(eventError(status))
                ? translate('settings:retryBackup')
                : translate('settings:backUpNow')}
            </Button>
          </div>
          <p className="muted backup-last-success">
            {status?.last_success
              ? translate('settings:lastSuccess', {
                  value1: new Date(status.last_success).toLocaleString(currentLocale()),
                })
              : translate('settings:noSuccessfulBackupsYet')}
          </p>
          {!!coverage.length && (
            <details className="backup-coverage">
              <summary>
                {translate('settings:authenticationToCompleteOrConfigureOnTheDestination')}
                {coverage.length} {translate('settings:connections2')}
              </summary>
              <ul>
                {coverage.map((item) => (
                  <li key={item.connection_id}>
                    <div>
                      <strong>{item.name}</strong>
                      <span className="muted">
                        {errorMessage(item.reason_message || item.reason)}
                      </span>
                    </div>
                    {item.can_save && (
                      <Button
                        size="sm"
                        variant="light"
                        isDisabled={!!busy}
                        onPress={() => onEditConnection(item.connection_id)}
                      >
                        {translate('settings:completeCredentials')}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <ErrorNotice
            message={error?.area === 'backup' ? errorMessage(error.message) : ''}
            onDismiss={() => setError(undefined)}
          />
          {(errorMessage(eventError(automaticBackup)) || errorMessage(eventError(status))) && (
            <details className="error backup-failure-details">
              <summary>{translate('settings:lastBackupFailed')}</summary>
              <p>{errorMessage(eventError(automaticBackup)) || errorMessage(eventError(status))}</p>
            </details>
          )}
        </section>
      )}
    </>
  );
}
