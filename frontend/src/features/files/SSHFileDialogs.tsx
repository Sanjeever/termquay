import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHFiles from './useSSHFiles';
import type useSSHDocks from './useSSHDocks';
import type useSSHTabs from './useSSHTabs';

import Modal from '../../components/Modal';
import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { errorMessage, eventError } from '../../lib/errors.ts';
import { lazy, Suspense } from 'react';
import { Button, ModalBody, ModalContent, ModalFooter, ModalHeader } from '../../components/ui';
import { formatKey } from './editorFormat';
import SudoAuthorizationDialog from './SudoAuthorizationDialog';
import { savedEncoding } from './fileDrafts';
const FileConflictView = lazy(() => import('./FileConflictView'));
const RemoteLogDialog = lazy(() => import('./RemoteLogDialog'));
const LinuxInspectionDialog = lazy(() => import('../monitor/LinuxInspectionDialog'));
export default function SSHFileDialogs({
  workspace,
  files,
  docks,
  tabActions,
}: {
  workspace: ReturnType<typeof useSSHWorkspace>;
  files: ReturnType<typeof useSSHFiles>;
  docks: ReturnType<typeof useSSHDocks>;
  tabActions: ReturnType<typeof useSSHTabs>;
}) {
  const {
    sessionID,
    target,
    visible,
    setError,
    drafts,
    draftsRef,
    updateDrafts,
    rereading,
    setRereading,
    reread,
    setDirectoryRequest,
    closing,
    setClosing,
    directSavePath,
    setDirectSavePath,
    conflict,
    review,
    setReview,
    sudoPrompt,
    sudoConflict,
    resourceLog,
    setResourceLog,
    resourceService,
    setResourceService,
    answerSudo,
  } = workspace;
  const { save, setConflict, openTerminalFile } = files;
  const { showFiles } = docks;
  const { close, closingDraft } = tabActions;

  return (
    <>
      {review?.owner === sessionID && (
        <Suspense fallback={null}>
          <FileConflictView
            sessionID={sessionID}
            path={review.draft.path}
            encoding={savedEncoding(review.draft)}
            lineEnding={review.draft.line_ending || 'LF'}
            remoteDocument={review.draft}
            content={review.content}
            onClose={() => setReview(undefined)}
            onApply={(content) => {
              if (!draftsRef.current.includes(review.draft)) setError(uiMessage('ai:staleEdit'));
              else
                updateDrafts((prev) =>
                  prev.map((d) =>
                    d === review.draft
                      ? { ...d, content, reloadEpoch: (d.reloadEpoch ?? 0) + 1 }
                      : d,
                  ),
                );
              setReview(undefined);
            }}
          />
        </Suspense>
      )}
      {conflict && drafts.find((d) => d.path === conflict) && (
        <Suspense
          fallback={
            <div className="session-status" role="status">
              {translate('files:loadingDiffView')}
            </div>
          }
        >
          <FileConflictView
            key={`${sessionID}:${conflict}`}
            sessionID={sessionID}
            path={conflict}
            content={drafts.find((d) => d.path === conflict)!.content}
            encoding={savedEncoding(drafts.find((d) => d.path === conflict)!)}
            lineEnding={drafts.find((d) => d.path === conflict)!.line_ending || 'LF'}
            remoteDocument={sudoConflict}
            onClose={() => setConflict('')}
            onApply={(content, remote) => {
              updateDrafts((prev) =>
                prev.map((d) =>
                  d.path === conflict
                    ? {
                        ...d,
                        content,
                        saved: remote.content,
                        savedFormat: formatKey(remote),
                        revision: remote.revision,
                        needsReview: false,
                        recovery: false,
                        error: '',
                      }
                    : d,
                ),
              );
              setConflict('');
            }}
          />
        </Suspense>
      )}
      {resourceLog && (
        <Suspense fallback={<p role="status">{translate('files:loadingLogs')}</p>}>
          <RemoteLogDialog
            workspace={sessionID}
            path={resourceLog}
            visible={visible}
            onClose={() => setResourceLog('')}
          />
        </Suspense>
      )}
      {resourceService && (
        <Suspense fallback={<p role="status">{translate('files:loadingServices')}</p>}>
          <LinuxInspectionDialog
            workspace={sessionID}
            initialOrder="services"
            initialUnit={resourceService}
            onDirectory={(path) => {
              showFiles();
              setDirectoryRequest({ path, sequence: Date.now(), locate: true });
            }}
            onFile={(path) => openTerminalFile(path, 1)}
            onClose={() => setResourceService('')}
          />
        </Suspense>
      )}
      {sudoPrompt && (
        <SudoAuthorizationDialog {...sudoPrompt} target={target} onAnswer={answerSudo} />
      )}
      <Modal isOpen={!!directSavePath} onClose={() => setDirectSavePath('')} className="app-dialog">
        <ModalContent>
          <ModalHeader>{translate('files:saveDirectly')}</ModalHeader>
          <ModalBody>
            <p className="file-path">{directSavePath}</p>
            <p>{translate('files:directWritePartialWarning')}</p>
          </ModalBody>
          <ModalFooter>
            <Button autoFocus variant="light" onPress={() => setDirectSavePath('')}>
              {translate('files:cancel')}
            </Button>
            <Button
              color="danger"
              onPress={() => {
                void save(directSavePath, true);
                setDirectSavePath('');
              }}
            >
              {translate('files:saveDirectly')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={!!closingDraft}
        onClose={() => !closingDraft?.saving && setClosing('')}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>{translate('files:saveFileChanges')}</ModalHeader>
          <ModalBody>
            <p className="file-path">{closing}</p>
            {errorMessage(eventError(closingDraft)) && (
              <p className="error" role="alert">
                {errorMessage(eventError(closingDraft))}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              isDisabled={closingDraft?.saving}
              onPress={() => setClosing('')}
            >
              {translate('files:cancel')}
            </Button>
            <Button
              color="danger"
              variant="light"
              isDisabled={closingDraft?.saving}
              onPress={() => close(closing, true)}
            >
              {translate('files:discardChanges')}
            </Button>
            <Button
              color="primary"
              isLoading={closingDraft?.saving}
              onPress={async () => {
                if (await save(closing)) close(closing, true);
              }}
            >
              {translate('files:saveAndClose')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal isOpen={!!rereading} onClose={() => setRereading('')} className="app-dialog">
        <ModalContent>
          <ModalHeader>{translate('files:reloadRemoteFile')}</ModalHeader>
          <ModalBody>
            <p className="file-path">{rereading}</p>
            <p>{translate('files:thisReplacesTheLocalDraftCopyAnyContent')}</p>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={() => setRereading('')}>
              {translate('files:cancel')}
            </Button>
            <Button color="danger" onPress={() => void reread(rereading)}>
              {translate('files:discardDraftAndReload')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
