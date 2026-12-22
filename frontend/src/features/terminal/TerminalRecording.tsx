import type useTerminalState from './useTerminalState';
import type useTerminalRecording from './useTerminalRecording';

import Modal from '../../components/Modal';
import { t as translate } from '../../i18n/index.ts';
import Tooltip from '../../components/Tooltip';
import { errorMessage, eventError } from '../../lib/errors.ts';
import { Clipboard } from '@wailsio/runtime';
import { Button, ModalContent, ModalHeader, ModalBody, ModalFooter } from '../../components/ui';
import { OpenTerminalLogDirectory } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import ErrorNotice from '../../components/ErrorNotice';

export default function TerminalRecording({
  view,
  recording,
}: {
  view: ReturnType<typeof useTerminalState>;
  recording: ReturnType<typeof useTerminalRecording>;
}) {
  const { id, error, reportError, clearError, connected } = view;
  const {
    logError,
    setLogErrorDismissed,
    logConfirm,
    setLogConfirm,
    log,
    logBusy,
    startLog,
    finishLog,
    pauseLog,
  } = recording;

  return (
    <>
      {log?.directory && (
        <div className="session-status terminal-recording-status" role="status">
          <span className={log.recording ? 'recording-indicator' : ''}>
            {errorMessage(eventError(log))
              ? translate('terminal:recordingStoppedUnexpectedly')
              : !connected
                ? translate('terminal:recordingFinished')
                : log.finished
                  ? translate('terminal:saved2', {
                      value1: translate('connections:logs'),
                    })
                  : log.recording
                    ? translate('terminal:logging')
                    : translate('terminal:paused')}
          </span>
          <Tooltip content={log.directory}>
            <span className="recording-file file-path">{translate('terminal:aNSIOutputLog')}</span>
          </Tooltip>
          <div className="status-spacer" />
          {connected && !log.finished && (
            <>
              {log.recording ? (
                <button className="session-tool" disabled={logBusy} onClick={() => void pauseLog()}>
                  {translate('terminal:pause')}
                </button>
              ) : (
                <button
                  className="session-tool"
                  disabled={logBusy || !!errorMessage(eventError(log))}
                  onClick={() => void startLog()}
                >
                  {translate('terminal:resume')}
                </button>
              )}
              <button className="session-tool" disabled={logBusy} onClick={() => void finishLog()}>
                {translate('terminal:finishLogging')}
              </button>
            </>
          )}
          {connected ? (
            <button
              className="session-tool"
              onClick={() => {
                OpenTerminalLogDirectory(id)
                  .then(() => clearError('log'))
                  .catch((e) => reportError('log', e));
              }}
            >
              {translate('terminal:showInFolder')}
            </button>
          ) : (
            <button
              className="session-tool"
              onClick={() => {
                Clipboard.SetText(log.directory)
                  .then(() => clearError('clipboard'))
                  .catch((e) => reportError('clipboard', e));
              }}
            >
              {translate('terminal:copySaveLocation')}
            </button>
          )}
          {logError && (
            <button className="session-tool error" onClick={() => setLogErrorDismissed(false)}>
              {translate('terminal:viewError')}
            </button>
          )}
        </div>
      )}
      <Modal
        isOpen={logConfirm}
        onClose={() => {
          if (!logBusy) {
            setLogConfirm(false);
            clearError('log');
          }
        }}
        isDismissable={!logBusy}
        isKeyboardDismissDisabled={logBusy}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>{translate('terminal:saveOutputLog2')}</ModalHeader>
          <ModalBody>
            <p>{translate('terminal:saveRawANSIOutputFromNowOnFor')}</p>
            <div className="recording-destination">
              <span className="muted">{translate('terminal:saveLocally')}</span>
              <span>{translate('terminal:selectedFolderSeparateSessionDirectoryAnsi')}</span>
            </div>
            <p className="muted">
              {translate('terminal:outputMayContainPasswordsTokensOrOtherSensitive')}
            </p>
            <details>
              <summary>{translate('terminal:recordingLimits')}</summary>
              <p className="muted">{translate('terminal:keepsUpToThree8MiBLogSegments')}</p>
            </details>
            <ErrorNotice
              message={error?.source === 'log' ? errorMessage(error.message) : ''}
              onDismiss={() => clearError('log')}
            />
          </ModalBody>
          <ModalFooter>
            <Button
              variant="light"
              isDisabled={logBusy}
              onPress={() => {
                setLogConfirm(false);
                clearError('log');
              }}
            >
              {translate('terminal:cancel')}
            </Button>
            <Button color="primary" isLoading={logBusy} onPress={() => void startLog()}>
              {translate('terminal:selectLocationAndStartLogging')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
