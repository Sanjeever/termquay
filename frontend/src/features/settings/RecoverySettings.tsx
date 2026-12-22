import Modal from '../../components/Modal';
import { eventError, errorMessage } from '../../lib/errors.ts';
import { t as translate } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import Tooltip from '../../components/Tooltip';

import { useEffect, useState } from 'react';
import { Button, ModalContent, ModalHeader, ModalBody, ModalFooter } from '../../components/ui';
import { ReadRecoveryDraft } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { RecoveryDraft } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import type useDraftRecovery from '../workspaces/useDraftRecovery';
export default function RecoverySettings({
  recovery,
}: {
  recovery: ReturnType<typeof useDraftRecovery>;
}) {
  useTranslation();
  const [action, setAction] = useState<'disable' | 'clear'>();
  const [view, setView] = useState<RecoveryDraft>();
  const [error, setError] = useMessageState('');
  const [busy, setBusy] = useState(false);
  const refresh = recovery.refresh;
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return (
    <div className="settings-section">
      <h2>{translate('settings:localDraftRecovery')}</h2>
      <div className="settings-row">
        <Tooltip content={translate('settings:encryptDraftsLocallyForSevenDaysUpTo')}>
          <label>
            <input
              type="checkbox"
              aria-label={translate('settings:encryptedLocalDraftRecovery')}
              checked={recovery.enabled}
              disabled={!recovery.state || busy}
              onChange={async (e) => {
                if (!e.target.checked) {
                  setAction('disable');
                  return;
                }
                setBusy(true);
                try {
                  await recovery.setEnabled(true);
                } catch (e) {
                  setError(e);
                } finally {
                  setBusy(false);
                }
              }}
            />
            {translate('settings:encryptedLocalDraftRecovery')}
          </label>
        </Tooltip>
        {recovery.state?.session_only && (
          <span className="muted">
            {translate('settings:sessionStorageRecoveryAfterRestartIsNotGuaranteed')}
          </span>
        )}
      </div>
      <div className="button-row">
        <Button size="sm" variant="light" onPress={() => void recovery.refresh()}>
          {translate('settings:refresh')}
        </Button>
        <Button
          size="sm"
          variant="light"
          isDisabled={busy || !recovery.state?.drafts?.length}
          onPress={() => setAction('clear')}
        >
          {translate('settings:clearSavedDrafts')}
        </Button>
        {errorMessage(eventError(recovery)) && (
          <Button
            size="sm"
            variant="light"
            onPress={() => {
              void recovery.flush().catch((e) => setError(e));
            }}
          >
            {translate('settings:retrySaving')}
          </Button>
        )}
      </div>
      {(error || errorMessage(eventError(recovery))) && (
        <p role="alert" className="error">
          {error || errorMessage(eventError(recovery))}
        </p>
      )}
      {(recovery.state?.drafts || []).map((d) => (
        <div className="settings-row" key={`${d.workspace}:${d.path}`}>
          <span className="file-path">
            {d.path}
            <small className="muted">
              {' '}
              · {d.workspace_name || d.workspace.slice(0, 6)} · {d.bytes} B
            </small>
          </span>
          <Button
            size="sm"
            variant="light"
            onPress={async () => {
              try {
                setView(await ReadRecoveryDraft(d.workspace, d.path));
                setError('');
              } catch (e) {
                setError(e);
              }
            }}
          >
            {translate('settings:viewDrafts')}
          </Button>
        </div>
      ))}
      <Modal isOpen={!!action} onClose={() => !busy && setAction(undefined)} className="app-dialog">
        <ModalContent>
          <ModalHeader>
            {action === 'disable'
              ? translate('settings:disableAndClearLocalDrafts')
              : translate('settings:clearSavedDrafts')}
          </ModalHeader>
          <ModalBody>
            <p>{translate('settings:savedRecoveryCopiesOnThisDeviceWillBe')}</p>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="light" isDisabled={busy} onPress={() => setAction(undefined)}>
              {translate('settings:cancel')}
            </Button>
            <Button
              color="danger"
              isLoading={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  if (action === 'disable') await recovery.setEnabled(false);
                  else await recovery.clear();
                  setAction(undefined);
                  setError('');
                } catch (e) {
                  setError(e);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {translate('settings:confirmClearing')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={!!view}
        onClose={() => setView(undefined)}
        className="app-dialog"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader>{translate('settings:localDrafts')}</ModalHeader>
          <ModalBody>
            <p className="file-path">{view?.path}</p>
            <textarea
              aria-label={translate('settings:restoreDraftContent')}
              readOnly
              rows={12}
              value={view?.content || ''}
            />
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={() => setView(undefined)}>
              {translate('settings:off')}
            </Button>
            <Button
              onPress={() =>
                navigator.clipboard.writeText(view?.content || '').catch((e) => setError(e))
              }
            >
              {translate('settings:copyDraft')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
