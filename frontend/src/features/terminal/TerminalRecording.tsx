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
    logFormat,
    setPlayback,
    logBusy,
    recordingElapsed,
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
                      value1:
                        log.format === 'asciicast'
                          ? translate('terminal:recordingNoun')
                          : translate('connections:logs'),
                    })
                  : log.recording
                    ? log.format === 'asciicast'
                      ? translate('terminal:recording')
                      : translate('terminal:logging')
                    : translate('terminal:paused')}
          </span>
          {log.format === 'asciicast' && !log.finished && (
            <span className="recording-duration" aria-hidden="true">
              {Math.floor(recordingElapsed / 60)
                .toString()
                .padStart(2, '0')}
              :{(recordingElapsed % 60).toString().padStart(2, '0')}
            </span>
          )}
          <Tooltip content={log.file || log.directory}>
            <span className="recording-file file-path">
              {log.format === 'asciicast' ? 'session.cast' : translate('terminal:aNSIOutputLog')}
            </span>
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
                  onClick={() => void startLog(log.format === 'asciicast' ? 'asciicast' : 'ansi')}
                >
                  {translate('terminal:resume')}
                </button>
              )}
              <button className="session-tool" disabled={logBusy} onClick={() => void finishLog()}>
                {log.format === 'asciicast'
                  ? translate('terminal:finishRecording')
                  : translate('terminal:finishLogging')}
              </button>
            </>
          )}
          {!log.recording && log.format === 'asciicast' && (
            <button
              className="session-tool"
              disabled={logBusy}
              onClick={() => setPlayback(connected ? 'current' : 'file')}
            >
              {connected ? translate('terminal:play') : translate('terminal:openRecording')}
            </button>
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
                Clipboard.SetText(log.file || log.directory)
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
          <ModalHeader>
            {logFormat === 'asciicast'
              ? translate('terminal:startTerminalRecording')
              : translate('terminal:saveOutputLog2')}
          </ModalHeader>
          <ModalBody>
            <p>
              {logFormat === 'asciicast'
                ? translate('terminal:recordTerminalOutputFromNowOnForLocal')
                : translate('terminal:saveRawANSIOutputFromNowOnFor')}
            </p>
            <div className="recording-destination">
              <span className="muted">{translate('terminal:saveLocally')}</span>
              <span>
                {logFormat === 'asciicast'
                  ? translate('terminal:selectedFolderSeparateRecordingDirectorySessionCast')
                  : translate('terminal:selectedFolderSeparateSessionDirectoryAnsi')}
              </span>
            </div>
            <p className="muted">
              {translate('terminal:outputMayContainPasswordsTokensOrOtherSensitive')}
            </p>
            <details>
              <summary>{translate('terminal:recordingLimits')}</summary>
              <p className="muted">
                {logFormat === 'asciicast'
                  ? translate('terminal:stopsAt16MiBOr100000EventsAnd')
                  : translate('terminal:keepsUpToThree8MiBLogSegments')}
              </p>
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
              {logFormat === 'asciicast'
                ? translate('terminal:selectLocationAndStartRecording')
                : translate('terminal:selectLocationAndStartLogging')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
