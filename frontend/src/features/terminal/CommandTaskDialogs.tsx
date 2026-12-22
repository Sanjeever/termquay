import Modal from '../../components/Modal';
import { t as translate } from '../../i18n/index.ts';
import { Button, ModalBody, ModalContent, ModalFooter, ModalHeader } from '../../components/ui';
import ErrorNotice from '../../components/ErrorNotice';
import {
  DeleteCommandTask,
  SaveCommandRun,
  DeleteCommandRun,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { CommandTasksViews } from './useCommandTasks';
import { emptyTask } from './commandDraft';

export default function CommandTaskDialogs({
  open,
  onRun,
  section,
  setTasks,
  task,
  submitting,
  setSubmitting,
  error,
  setError,
  discard,
  setDiscard,
  savingTask,
  setSavingTask,
  taskName,
  setTaskName,
  deletingTask,
  setDeletingTask,
  runID,
  setRunID,
  savingHistory,
  setSavingHistory,
  deletingHistory,
  setDeletingHistory,
  inspecting,
  summary,
  invalid,
  choose,
  saveTask,
}: CommandTasksViews['commandTaskDialogs']) {
  return (
    <>
      <Modal
        isOpen={!!discard && open}
        onClose={() => setDiscard(undefined)}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>{translate('terminal:currentContentsHaveNotBeenSaved')}</ModalHeader>
          <ModalBody>
            <p>{translate('terminal:replacingDiscardsCurrentEdits')}</p>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={() => setDiscard(undefined)}>
              {translate('terminal:backToEditing')}
            </Button>
            <Button
              color="danger"
              onPress={() => {
                const value = discard;
                setDiscard(undefined);
                if (value) choose(value.task, value.section, value.selection);
              }}
            >
              {translate('terminal:discardChangesAndContinue')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={savingTask && open}
        onClose={() => !submitting && setSavingTask(false)}
        className="app-dialog command-save-dialog"
        isDismissable={!submitting}
      >
        <ModalContent>
          <ModalHeader>
            {task.id ? translate('terminal:saveTaskChanges') : translate('terminal:saveAsTask2')}
          </ModalHeader>
          <ModalBody>
            <label className="form-field">
              {translate('terminal:taskName')}
              <input
                autoFocus
                maxLength={128}
                value={taskName}
                disabled={submitting}
                onChange={(event) => setTaskName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void saveTask();
                  }
                }}
              />
            </label>
            <ErrorNotice message={error} />
          </ModalBody>
          <ModalFooter>
            <Button variant="light" isDisabled={submitting} onPress={() => setSavingTask(false)}>
              {translate('terminal:cancel')}
            </Button>
            <Button
              color="primary"
              isLoading={submitting}
              isDisabled={!taskName.trim() || invalid}
              onPress={() => void saveTask()}
            >
              {translate('terminal:save')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={deletingTask && open}
        onClose={() => !submitting && setDeletingTask(false)}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>
            {translate('terminal:deleteTask2')}
            {task.name}”？
          </ModalHeader>
          <ModalBody>
            <ErrorNotice message={error} />
          </ModalBody>
          <ModalFooter>
            <Button variant="light" isDisabled={submitting} onPress={() => setDeletingTask(false)}>
              {translate('terminal:cancel')}
            </Button>
            <Button
              color="danger"
              isLoading={submitting}
              onPress={async () => {
                setSubmitting(true);
                setError('');
                try {
                  await DeleteCommandTask(task.id);
                  setTasks((previous) => previous.filter((item) => item.id !== task.id));
                  choose(emptyTask(inspecting), section);
                  setDeletingTask(false);
                } catch (e) {
                  setError(e);
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              {translate('terminal:delete')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={savingHistory && open}
        onClose={() => !submitting && setSavingHistory(false)}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>{translate('terminal:saveExecutionRecord')}</ModalHeader>
          <ModalBody>
            <p>{translate('terminal:expandedCommandsDestinationAddressesAndOutputAreEncrypted')}</p>
            <ErrorNotice message={error} />
          </ModalBody>
          <ModalFooter>
            <Button variant="light" isDisabled={submitting} onPress={() => setSavingHistory(false)}>
              {translate('terminal:cancel')}
            </Button>
            <Button
              color="primary"
              isLoading={submitting}
              onPress={async () => {
                setSubmitting(true);
                setError('');
                try {
                  onRun(await SaveCommandRun(runID));
                  setSavingHistory(false);
                } catch (e) {
                  setError(e);
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              {translate('terminal:saveEncrypted')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal
        isOpen={deletingHistory && open}
        onClose={() => !submitting && setDeletingHistory(false)}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>{translate('terminal:removeExecutionRecord')}</ModalHeader>
          <ModalBody>
            <p>
              {summary?.saved
                ? translate('terminal:thisDeletesTheLocalEncryptedRecordAndCurrent')
                : translate('terminal:thisDiscardsCurrentRunResults')}
            </p>
            <ErrorNotice message={error} />
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              isDisabled={submitting}
              onPress={() => setDeletingHistory(false)}
            >
              {translate('terminal:cancel')}
            </Button>
            <Button
              color="danger"
              isLoading={submitting}
              onPress={async () => {
                setSubmitting(true);
                setError('');
                try {
                  await DeleteCommandRun(runID);
                  setRunID('');
                  setDeletingHistory(false);
                } catch (e) {
                  setError(e);
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              {translate('terminal:remove')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
