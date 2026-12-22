import type useBackupSettings from './useBackupSettings';

import { t as translate } from '../../i18n/index.ts';
import { errorMessage } from '../../lib/errors.ts';
import { Button, Input } from '../../components/ui';
import { CheckSavedWebDAV } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import ErrorNotice from '../../components/ErrorNotice';

export default function BackupLocation({ model }: { model: ReturnType<typeof useBackupSettings> }) {
  const {
    automaticBackup,
    preferences,
    locationEditing,
    setLocationEditing,
    checked,
    setChecked,
    busy,
    error,
    setError,
    setLoadRevision,
    run,
    saveLocation,
  } = model;

  return (
    <>
      <section className="backup-section">
        <div className="backup-section-heading">
          <h3>{translate('settings:backupLocation')}</h3>
          {preferences?.configured && !locationEditing && (
            <Button
              size="sm"
              variant="light"
              isDisabled={!!busy}
              onPress={() => setLocationEditing(true)}
            >
              {translate('settings:edit')}
            </Button>
          )}
        </div>
        {!preferences && !error && (
          <p role="status" className="muted">
            {translate('settings:readingSettings')}
          </p>
        )}
        {preferences &&
          (locationEditing ? (
            <form onSubmit={(event) => void saveLocation(event)}>
              <Input
                name="url"
                type="url"
                label={translate('settings:webDAVURL')}
                labelPlacement="outside"
                placeholder="https://"
                defaultValue={preferences.url}
                size="sm"
                isRequired
                isDisabled={!!busy}
              />
              <Input
                name="directory"
                label={translate('settings:backupDirectory')}
                labelPlacement="outside"
                defaultValue={preferences.directory}
                size="sm"
                isRequired
                isDisabled={!!busy}
              />
              <div className="backup-form-columns">
                <Input
                  name="username"
                  label={translate('settings:username')}
                  labelPlacement="outside"
                  defaultValue={preferences.username}
                  autoComplete="off"
                  size="sm"
                  isDisabled={!!busy}
                />
                <Input
                  name="password"
                  label={translate('settings:webDAVPassword')}
                  labelPlacement="outside"
                  placeholder={
                    preferences.password_saved ? translate('settings:savedLeaveBlankToReuse') : ''
                  }
                  type="password"
                  autoComplete="off"
                  size="sm"
                  isDisabled={!!busy}
                />
              </div>
              <div className="button-row">
                <Button
                  size="sm"
                  type="submit"
                  color="primary"
                  isLoading={busy === 'location'}
                  isDisabled={!!busy}
                >
                  {translate('settings:saveLocation')}
                </Button>
                {preferences.configured && (
                  <Button
                    size="sm"
                    variant="light"
                    isDisabled={!!busy}
                    onPress={() => setLocationEditing(false)}
                  >
                    {translate('settings:cancel')}
                  </Button>
                )}
              </div>
            </form>
          ) : (
            <>
              <dl className="backup-location">
                <div>
                  <dt>{translate('settings:uRL')}</dt>
                  <dd>
                    {preferences.url.replace(/\/$/, '')}/{preferences.directory}
                  </dd>
                </div>
                {preferences.username && (
                  <div>
                    <dt>{translate('settings:user')}</dt>
                    <dd>{preferences.username}</dd>
                  </div>
                )}
              </dl>
              <Button
                size="sm"
                variant="bordered"
                isLoading={busy === 'location'}
                isDisabled={!!busy}
                onPress={() =>
                  void run('location', async () => {
                    await CheckSavedWebDAV();
                    setChecked(true);
                  })
                }
              >
                {checked
                  ? translate('settings:readWriteAndPublicationChecksPassed')
                  : translate('settings:checkConnection')}
              </Button>
            </>
          ))}
        <ErrorNotice
          message={error?.area === 'location' ? errorMessage(error.message) : ''}
          onDismiss={preferences ? () => setError(undefined) : undefined}
        >
          {!preferences && (
            <button
              className="session-tool"
              onClick={() => {
                setError(undefined);
                setLoadRevision((value) => value + 1);
                void automaticBackup.refresh(true);
              }}
            >
              {translate('settings:reloadBackupSettings')}
            </button>
          )}
        </ErrorNotice>
      </section>
    </>
  );
}
