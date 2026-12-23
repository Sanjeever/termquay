import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHFiles from './useSSHFiles';
import type useSSHTabs from './useSSHTabs';
import type useSSHDocks from './useSSHDocks';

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
const FileSearchDialog = lazy(() => import('./FileSearchDialog'));
const OpenLogDialog = lazy(() => import('./OpenLogDialog'));
export default function SSHFileDialogs({
  workspace,
  files,
  tabActions,
  docks,
  activeFile,
}: {
  workspace: ReturnType<typeof useSSHWorkspace>;
  files: ReturnType<typeof useSSHFiles>;
  tabActions: ReturnType<typeof useSSHTabs>;
  docks: ReturnType<typeof useSSHDocks>;
  activeFile: string;
}) {
  const {
    sessionID,
    target,
    setError,
    drafts,
    draftsRef,
    updateDrafts,
    rereading,
    setRereading,
    reread,
    closing,
    setClosing,
    directSavePath,
    setDirectSavePath,
    conflict,
    review,
    setReview,
    sudoPrompt,
    sudoConflict,
    answerSudo,
  } = workspace;
  const { save, setConflict } = files;
  const { close, closingDraft } = tabActions;

  return (
    <>
      {workspace.visible && workspace.fileTool && (
        <Suspense fallback={null}>
          {workspace.fileTool === 'search' ? (
            <FileSearchDialog
              key={sessionID}
              workspace={sessionID}
              directory={workspace.directory}
              searchContent
              onClose={() => workspace.setFileTool(undefined)}
              onOpen={async (match) => {
                if (!match.directory) return files.openTerminalFile(match.path, match.line || 1);
                docks.showFiles();
                workspace.setDirectoryRequest((previous) => ({
                  path: match.path,
                  sequence: (previous?.sequence || 0) + 1,
                  locate: true,
                }));
              }}
            />
          ) : (
            <OpenLogDialog
              key={sessionID}
              workspace={sessionID}
              target={target}
              initialPath={activeFile}
              onClose={() => workspace.setFileTool(undefined)}
            />
          )}
        </Suspense>
      )}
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
