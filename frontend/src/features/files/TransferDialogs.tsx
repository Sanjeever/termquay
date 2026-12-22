import type useTransferPanel from './useTransferPanel';

import Modal from '../../components/Modal';
import { eventError, errorMessage } from '../../lib/errors.ts';
import { t as translate } from '../../i18n/index.ts';
import SelectControl from '../../components/SelectControl';
import ErrorNotice from '../../components/ErrorNotice';
import { Button, ModalContent, ModalHeader, ModalBody, ModalFooter } from '../../components/ui';
import { bytes } from './transferFormat';

export default function TransferDialogs({ model }: { model: ReturnType<typeof useTransferPanel> }) {
  const {
    tasks,
    retry,
    setRetry,
    newName,
    setNewName,
    overwrite,
    setOverwrite,
    setFilter,
    retryBusy,
    setRetryBusy,
    resume,
    setResume,
    resumeWorkspace,
    setResumeWorkspace,
    resumeBusy,
    setResumeBusy,
    resumeAction,
    clearing,
    setClearing,
    clearBusy,
    removing,
    setRemoving,
    cancelling,
    setCancelling,
    cancelBusy,
    setCancelBusy,
    cancelTask,
    clearRecords,
    resumeTask,
    resumeTargets,
    removalTasks,
  } = model;

  return (
    <>
      <Modal
        isOpen={!!cancelTask}
        onClose={() => {
          if (!cancelBusy) {
            tasks.clearError(cancelling);
            setCancelling('');
          }
        }}
        isDismissable={!cancelBusy}
        isKeyboardDismissDisabled={cancelBusy}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>{translate('files:cancelTransfer')}</ModalHeader>
          <ModalBody>
            <p className="file-path">
              {errorMessage(cancelTask?.name_message || cancelTask?.name || '')}
            </p>
            <p>{translate('files:keepTemporaryFilesForResumingOrRemoveThem')}</p>
            <ErrorNotice
              message={tasks.errorTask === cancelling ? errorMessage(eventError(tasks)) : ''}
            />
          </ModalBody>
          <ModalFooter>
            <Button variant="light" isDisabled={cancelBusy} onPress={() => setCancelling('')}>
              {translate('files:back')}
            </Button>
            <Button
              variant="light"
              isDisabled={cancelBusy}
              onPress={async () => {
                setCancelBusy(true);
                try {
                  if (await tasks.cancel(cancelling)) setCancelling('');
                } finally {
                  setCancelBusy(false);
                }
              }}
            >
              {translate('files:cancelAndKeepStagingFiles')}
            </Button>
            <Button
              color="danger"
              isLoading={cancelBusy}
              onPress={async () => {
                setCancelBusy(true);
                try {
                  if (await tasks.cancelAndDiscard(cancelling, cancelTask?.workspace || ''))
                    setCancelling('');
                } finally {
                  setCancelBusy(false);
                }
              }}
            >
              {translate('files:cancelAndClearStagingFiles')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={clearing || !!removing}
        onClose={() => {
          if (!clearBusy) {
            tasks.clearError(removing);
            setClearing(false);
            setRemoving('');
          }
        }}
        isDismissable={!clearBusy}
        isKeyboardDismissDisabled={clearBusy}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>
            {translate(removing ? 'files:removeRecord' : 'files:clearTransferRecords')}
          </ModalHeader>
          <ModalBody>
            <p>{translate('files:removeRecordsRetainedStaging')}</p>
            <ul>
              {removalTasks.map((task) => (
                <li key={task.id}>
                  <span className="file-path">
                    {errorMessage(task.name_message || task.name)} · {task.target}
                  </span>
                  <details>
                    <summary>{translate('files:stagingPath')}</summary>
                    <p className="file-path">{task.temporary_path}</p>
                  </details>
                </li>
              ))}
            </ul>
            <ErrorNotice
              message={tasks.errorTask === removing ? errorMessage(eventError(tasks)) : ''}
            />
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              isDisabled={clearBusy}
              onPress={() => {
                tasks.clearError(removing);
                setClearing(false);
                setRemoving('');
              }}
            >
              {translate('files:cancel')}
            </Button>
            <Button color="danger" isLoading={clearBusy} onPress={() => void clearRecords()}>
              {translate(removing ? 'files:removeRecord' : 'files:clearTransferRecords')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={!!resumeTask}
        onClose={() => {
          if (!resumeBusy) {
            tasks.clearError(resume);
            setResume('');
          }
        }}
        className="app-dialog"
        isDismissable={!resumeBusy}
        isKeyboardDismissDisabled={resumeBusy}
      >
        <ModalContent>
          <ModalHeader>
            {resumeAction === 'resume'
              ? translate('files:continueFromInterruption')
              : translate('files:clearStagingFiles')}
          </ModalHeader>
          <ModalBody>
            <p>
              {errorMessage(resumeTask?.name_message || resumeTask?.name || '')}{' '}
              {translate('files:transferred')}
              {bytes(resumeTask?.completed || 0)}
            </p>
            <p className="file-path">
              {resumeTask?.target} · {resumeTask?.destination_path}
            </p>
            {(resumeAction === 'resume' || resumeTask?.direction === 'upload') &&
              (resumeTargets.length ? (
                <label className="form-field">
                  {translate('files:connectedWorkspaces')}
                  <SelectControl
                    aria-label={translate('files:connectedWorkspaces')}
                    disabled={resumeBusy}
                    value={resumeWorkspace}
                    onChange={(event) => setResumeWorkspace(event.target.value)}
                  >
                    <option value="">{translate('files:selectTheSameDestination')}</option>
                    {resumeTargets.map((workspace) => (
                      <option key={workspace.id} value={workspace.id}>
                        {workspace.name}
                      </option>
                    ))}
                  </SelectControl>
                </label>
              ) : (
                <p role="status">
                  {translate(
                    resumeAction === 'cleanup'
                      ? 'files:connectToDeleteRemoteStaging'
                      : 'files:connectToResumeTransfer',
                  )}
                </p>
              ))}
            {resumeAction === 'cleanup' && <p>{translate('files:deleteStagingPreventsResume')}</p>}
            <details open={resumeAction === 'cleanup'}>
              <summary>{translate('files:stagingPath')}</summary>
              <p className="file-path">{resumeTask?.temporary_path}</p>
            </details>
            <ErrorNotice
              message={tasks.errorTask === resume ? errorMessage(eventError(tasks)) : ''}
              onDismiss={() => tasks.clearError(resume)}
            />
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              isDisabled={resumeBusy}
              onPress={() => {
                tasks.clearError(resume);
                setResume('');
              }}
            >
              {translate('files:close')}
            </Button>
            {resumeAction === 'cleanup' && (
              <>
                <Button
                  variant="light"
                  isDisabled={resumeBusy}
                  onPress={() => {
                    tasks.clearError(resume);
                    setRemoving(resume);
                    setResume('');
                  }}
                >
                  {translate('files:removeRecord')}
                </Button>
                <Button
                  color="danger"
                  isDisabled={
                    resumeBusy ||
                    (resumeTask?.direction === 'upload' &&
                      !resumeTargets.some((workspace) => workspace.id === resumeWorkspace))
                  }
                  isLoading={resumeBusy}
                  onPress={async () => {
                    setResumeBusy(true);
                    try {
                      if (await tasks.discard(resume, resumeWorkspace)) setResume('');
                    } finally {
                      setResumeBusy(false);
                    }
                  }}
                >
                  {translate('files:deleteTemporaryFileAndRemoveRecord')}
                </Button>
              </>
            )}
            {resumeAction === 'resume' && resumeTask?.resumable && (
              <Button
                color="primary"
                isDisabled={!resumeWorkspace || resumeBusy}
                isLoading={resumeBusy}
                onPress={async () => {
                  setResumeBusy(true);
                  try {
                    if (await tasks.resume(resume, resumeWorkspace)) setResume('');
                  } finally {
                    setResumeBusy(false);
                  }
                }}
              >
                {translate('files:continueFromInterruption')}
              </Button>
            )}
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={!!retry}
        onClose={() => {
          if (!retryBusy) {
            tasks.clearError(retry);
            setRetry('');
          }
        }}
        isDismissable={!retryBusy}
        isKeyboardDismissDisabled={retryBusy}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>{translate('files:transferAgain')}</ModalHeader>
          <ModalBody>
            <label className="form-field">
              {translate('files:saveAsOptional')}
              <input
                aria-label={translate('files:saveAsFilename')}
                value={newName}
                disabled={retryBusy}
                onChange={(e) => setNewName(e.target.value)}
              />
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={overwrite}
                disabled={retryBusy}
                onChange={(e) => setOverwrite(e.target.checked)}
              />
              {translate('files:overwriteRegularFilesWithMatchingNames')}
            </label>
            {overwrite && (
              <p className="error">{translate('files:theRegularFileWithTheSameNameWill')}</p>
            )}
            <ErrorNotice
              message={tasks.errorTask === retry ? errorMessage(eventError(tasks)) : ''}
              onDismiss={() => tasks.clearError(retry)}
            />
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              isDisabled={retryBusy}
              onPress={() => {
                tasks.clearError(retry);
                setRetry('');
              }}
            >
              {translate('files:cancel')}
            </Button>
            <Button
              color="primary"
              isLoading={retryBusy}
              onPress={async () => {
                if (retryBusy) return;
                setRetryBusy(true);
                try {
                  if (await tasks.retry(retry, newName, overwrite)) {
                    setRetry('');
                    setFilter('all');
                  }
                } finally {
                  setRetryBusy(false);
                }
              }}
            >
              {translate('files:startNewTask')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
