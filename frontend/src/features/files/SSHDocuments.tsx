import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHFiles from './useSSHFiles';
import type useSSHPanes from './useSSHPanes';
import type useSSHTabs from './useSSHTabs';

import { t as translate } from '../../i18n/index.ts';
import { errorMessage, eventError } from '../../lib/errors.ts';
import { lazy, Suspense } from 'react';
import { Button } from '../../components/ui';
import { StartDownload } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import SelectControl from '../../components/SelectControl';
import { documentFormat, editorEncodings } from './editorFormat';
import ErrorNotice from '../../components/ErrorNotice';
import { isDirty, savedEncoding, fileErrorAction } from './fileDrafts';
const TextDocument = lazy(() => import('./TextDocument'));
const ImagePreview = lazy(() => import('./ImagePreview'));
export default function SSHDocuments({
  workspace,
  files,
  panes,
  tabActions,
}: {
  workspace: ReturnType<typeof useSSHWorkspace>;
  files: ReturnType<typeof useSSHFiles>;
  panes: ReturnType<typeof useSSHPanes>;
  tabActions: ReturnType<typeof useSSHTabs>;
}) {
  const {
    sessionID,
    state,
    shortcuts,
    visible,
    onReconnect,
    busy,
    setError,
    browseOnly,
    drafts,
    updateDrafts,
    requestReload,
    downloadErrors,
    clearDownloadError,
    activePane,
    fileOrder,
    markdownAnchor,
    setMarkdownAnchor,
    restoring,
    restoreReady,
    pendingErrors,
    fileJump,
    preparing,
    setDirectSavePath,
    setHistoryRequest,
  } = workspace;
  const { save, downloadDraft, setConflict, openSudo, openPath } = files;
  const { paneFor, shown, panePosition, imageFile } = panes;
  const { close, paneActivation } = tabActions;

  return (
    <>
      {fileOrder
        .filter((path) => !imageFile(path) && !drafts.some((d) => d.path === path))
        .map((path) => {
          const failure = pendingErrors[path];
          const retry = (encoding: string) => {
            void openPath(path, encoding, 'text').catch((e) => setError(e));
          };
          return (
            <div
              key={path}
              className="editor-tab pending-file"
              data-tab-id={path}
              hidden={!shown(path)}
              style={panePosition(paneFor(path))}
            >
              <p className="file-path">{path}</p>
              {failure ? (
                <ErrorNotice message={errorMessage(failure.message)} />
              ) : (
                <p role="status" className="muted">
                  {translate('files:readingFile')}
                </p>
              )}
              <div className="button-row">
                {failure?.code === 'file_encoding' && (
                  <SelectControl
                    aria-label={translate('files:openFileWithSpecifiedEncoding')}
                    value=""
                    disabled={restoring || !restoreReady}
                    onChange={(e) => {
                      if (e.target.value) retry(e.target.value);
                    }}
                  >
                    <option value="" disabled>
                      {translate('files:selectEncoding')}
                    </option>
                    {editorEncodings.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </SelectControl>
                )}
                {failure &&
                  !['file_encoding', 'file_binary', 'file_too_large', 'file_not_regular'].includes(
                    failure.code,
                  ) && (
                    <Button
                      size="sm"
                      variant="bordered"
                      isDisabled={restoring || !restoreReady}
                      onPress={() => retry(failure.encoding)}
                    >
                      {translate('files:retryReading2')}
                    </Button>
                  )}
                {failure && (
                  <Button
                    size="sm"
                    variant="light"
                    isDisabled={restoring || !restoreReady || state !== 'connected'}
                    onPress={() => void openSudo(path)}
                  >
                    {translate('files:openWithSudo')}
                  </Button>
                )}
                {failure && failure.code !== 'file_not_regular' && (
                  <Button
                    size="sm"
                    variant="light"
                    onPress={() => {
                      void StartDownload(sessionID, path).catch((e) => setError(e));
                    }}
                  >
                    {translate('files:downloadOriginalFile')}
                  </Button>
                )}
                {failure?.code === 'file_binary' && (
                  <Button
                    size="sm"
                    variant="light"
                    onPress={() => {
                      void openPath(path, 'UTF-8', 'image').catch((e) => setError(e));
                    }}
                  >
                    {translate('files:previewImage')}
                  </Button>
                )}
                <Button size="sm" variant="light" onPress={() => close(path)}>
                  {translate('files:closeFile')}
                </Button>
              </div>
            </div>
          );
        })}
      {fileOrder.filter(imageFile).map((path) => (
        <div
          key={`image:${path}`}
          className="editor-tab"
          data-tab-id={path}
          hidden={!shown(path)}
          style={panePosition(paneFor(path))}
          {...paneActivation(path)}
        >
          <Suspense
            fallback={
              <div className="view-loading" role="status">
                {translate('files:loadingImagePreview')}
              </div>
            }
          >
            <ImagePreview
              workspace={sessionID}
              path={path}
              visible={visible && shown(path)}
              onDownload={() => {
                void StartDownload(sessionID, path).catch((e) => setError(e));
              }}
              onText={() => {
                void openPath(path, 'UTF-8', 'text').catch((e) => setError(e));
              }}
            />
          </Suspense>
        </div>
      ))}
      {drafts.map((d) => {
        const recovery = fileErrorAction(d, state === 'connected');
        return (
          <div
            key={d.path}
            className={`editor-tab ${activePane === paneFor(d.path) ? 'focused-pane' : ''}`}
            data-tab-id={d.path}
            hidden={!shown(d.path) || imageFile(d.path)}
            style={panePosition(paneFor(d.path))}
            {...paneActivation(d.path)}
          >
            <ErrorNotice
              message={downloadErrors[d.path] ? translate('files:draftDownloadFailed') : ''}
              onDismiss={() => clearDownloadError(d.path)}
            >
              <p>{errorMessage(downloadErrors[d.path])}</p>
              <button className="session-tool" onClick={() => void downloadDraft(d.path)}>
                {translate('files:downloadCurrentContent')}
              </button>
            </ErrorNotice>
            {errorMessage(eventError(d)) && (
              <div className="file-save-error">
                <p role="alert" className="error">
                  {recovery === 'compare'
                    ? translate('files:reviewTheLatestRemoteContentBeforeSavingThe')
                    : d.errorOperation === 'read'
                      ? translate('files:fileReloadFailed')
                      : translate('files:fileSaveFailed')}
                </p>
                <details>
                  <summary>{errorMessage(eventError(d)).split('\n')[0]}</summary>
                  <p>{errorMessage(eventError(d))}</p>
                </details>
                <div className="button-row">
                  {recovery === 'compare' && (
                    <Button
                      size="sm"
                      variant="light"
                      isDisabled={d.saving}
                      onPress={() => setConflict(d.path)}
                    >
                      {translate('files:compareAndMerge')}
                    </Button>
                  )}
                  {recovery === 'reconnect' && (
                    <Button
                      size="sm"
                      variant="light"
                      isDisabled={busy || preparing}
                      onPress={onReconnect}
                    >
                      {translate('files:reconnect')}
                    </Button>
                  )}
                  {recovery === 'encoding' && (
                    <Button
                      size="sm"
                      variant="light"
                      isDisabled={d.saving}
                      onPress={() =>
                        updateDrafts((previous) =>
                          previous.map((item) =>
                            item.path === d.path
                              ? {
                                  ...item,
                                  encoding: 'UTF-8',
                                  error: '',
                                  errorOperation: undefined,
                                }
                              : item,
                          ),
                        )
                      }
                    >
                      {translate('files:useUTF8')}
                    </Button>
                  )}
                  {recovery === 'save' && (
                    <Button
                      size="sm"
                      variant="light"
                      isDisabled={d.saving}
                      onPress={() => void save(d.path)}
                    >
                      {translate('files:retrySave')}
                    </Button>
                  )}
                  {recovery === 'save' && !d.sudo && (
                    <Button
                      size="sm"
                      variant="light"
                      isDisabled={d.saving || state !== 'connected' || browseOnly}
                      onPress={() => setDirectSavePath(d.path)}
                    >
                      {translate('files:saveDirectly')}
                    </Button>
                  )}
                  {recovery === 'save' && !d.sudo && (
                    <Button
                      size="sm"
                      variant="light"
                      isDisabled={d.saving}
                      onPress={() => void openSudo(d.path)}
                    >
                      {translate('files:openWithSudo')}
                    </Button>
                  )}
                  {state === 'connected' && (
                    <Button
                      size="sm"
                      variant="light"
                      isDisabled={d.saving}
                      onPress={() => requestReload(d.path, savedEncoding(d))}
                    >
                      {translate('files:reload')}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="light"
                    onPress={() => {
                      navigator.clipboard.writeText(d.content).catch((e) => setError(e));
                    }}
                  >
                    {translate('files:copyDraft')}
                  </Button>
                </div>
              </div>
            )}
            <Suspense
              fallback={
                <div className="view-loading" role="status">
                  {translate('files:loadingEditor')}
                </div>
              }
            >
              <TextDocument
                workspace={sessionID}
                onHistory={() =>
                  setHistoryRequest({ path: d.path, owner: sessionID, validate: false })
                }
                onSaveAndValidate={
                  state === 'connected'
                    ? () => setHistoryRequest({ path: d.path, owner: sessionID, validate: true })
                    : undefined
                }
                anchor={markdownAnchor?.path === d.path ? markdownAnchor : undefined}
                onNavigate={(path, hash) => {
                  setMarkdownAnchor((previous) => ({
                    path,
                    hash,
                    sequence: (previous?.sequence || 0) + 1,
                  }));
                  void openPath(path).catch((error) => setError(error));
                }}
                completionShortcut={shortcuts.completion}
                path={d.path}
                jumpTo={fileJump?.path === d.path ? fileJump : undefined}
                content={d.content}
                format={documentFormat(d)}
                saving={d.saving}
                dirty={isDirty(d)}
                reloadEpoch={d.reloadEpoch}
                visible={visible && shown(d.path) && !imageFile(d.path)}
                focusOnShow={activePane === paneFor(d.path)}
                onChange={(value, format) =>
                  updateDrafts((prev) =>
                    prev.map((item) =>
                      item.path === d.path ? { ...item, ...format, content: value } : item,
                    ),
                  )
                }
                onSave={() => void save(d.path)}
                onReload={(encoding) => requestReload(d.path, encoding)}
                onDownload={() => void downloadDraft(d.path)}
              />
            </Suspense>
          </div>
        );
      })}
    </>
  );
}
