import type useBackupSettings from './useBackupSettings';

import { t as translate } from '../../i18n/index.ts';
import { Button, Input } from '../../components/ui';
import { workflowBackupOptions } from './backupContent';

export default function LocalBackupFiles({
  model,
}: {
  model: ReturnType<typeof useBackupSettings>;
}) {
  const {
    connections,
    preferences,
    busy,
    setRestoring,
    allConnections,
    setAllConnections,
    connectionIDs,
    setConnectionIDs,
    search,
    setSearch,
    localForm,
    exportFile,
  } = model;

  return (
    <>
      {preferences && (
        <details className="backup-local-files">
          <summary>{translate('settings:localEncryptedFile')}</summary>
          <form
            ref={localForm}
            onSubmit={(event) => {
              event.preventDefault();
              void exportFile();
            }}
          >
            <Input
              name="password"
              label={translate('settings:exportEncryptionPassword')}
              labelPlacement="outside"
              placeholder={
                preferences.recovery_saved
                  ? translate('settings:leaveBlankToUseTheSavedPassword')
                  : ''
              }
              type="password"
              autoComplete="new-password"
              size="sm"
              isDisabled={!!busy}
            />
            <fieldset className="backup-content-options" disabled={!!busy}>
              <legend>{translate('settings:exportContents')}</legend>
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
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={allConnections}
                disabled={!!busy}
                onChange={(event) => setAllConnections(event.target.checked)}
              />
              {translate('settings:allConnections')}
            </label>
            {!allConnections && (
              <>
                <Input
                  aria-label={translate('settings:filterExportedConnections')}
                  placeholder={translate('settings:searchConnections')}
                  size="sm"
                  value={search}
                  onValueChange={setSearch}
                />
                <div className="backup-connection-list">
                  {connections
                    .filter((connection) =>
                      `${connection.name} ${connection.host}`
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                    )
                    .map((connection) => (
                      <label className="checkbox-label" key={connection.id}>
                        <input
                          type="checkbox"
                          disabled={
                            !!busy ||
                            (!connectionIDs.includes(connection.id) && connectionIDs.length >= 256)
                          }
                          checked={connectionIDs.includes(connection.id)}
                          onChange={(event) =>
                            setConnectionIDs((previous) =>
                              event.target.checked
                                ? [...previous, connection.id]
                                : previous.filter((id) => id !== connection.id),
                            )
                          }
                        />
                        {connection.name}
                        <small className="muted">{connection.host}</small>
                      </label>
                    ))}
                </div>
                <span className="muted">
                  {translate('settings:selected')}
                  {connectionIDs.length}
                  {translate('settings:256IncludingRequiredJumpHostsAndGroups')}
                </span>
              </>
            )}
            <div className="button-row">
              <Button
                size="sm"
                variant="bordered"
                type="submit"
                isLoading={busy === 'files'}
                isDisabled={!!busy}
              >
                {translate('settings:exportEncryptedFile')}
              </Button>
              <Button
                size="sm"
                variant="light"
                isDisabled={!!busy}
                onPress={() => setRestoring('')}
              >
                {translate('settings:restoreFromFile')}
              </Button>
            </div>
          </form>
        </details>
      )}
    </>
  );
}
