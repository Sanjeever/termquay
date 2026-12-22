import Modal from '../../components/Modal';
import { t as translate } from '../../i18n/index.ts';
import { lazy, Suspense } from 'react';
import { Button, ModalBody, ModalContent, ModalHeader, ModalFooter } from '../../components/ui';
import DirectorySyncDialog from './DirectorySyncDialog';
import RemoteLogDialog from './RemoteLogDialog';
import type { FileBrowserViews } from './useFileBrowser';

const FileSearchDialog = lazy(() => import('./FileSearchDialog'));
const FilePasteDialog = lazy(() => import('./FilePasteDialog'));
export default function FileOperationDialogs({
  id,
  connectionID,
  visible,
  onOpenFile,
  directory,
  batch,
  setBatch,
  error,
  setError,
  action,
  setAction,
  working,
  deletion,
  deleteProgress,
  pastePreview,
  setPastePreview,
  overwrite,
  setOverwrite,
  syncOpen,
  setSyncOpen,
  logPath,
  setLogPath,
  searchOpen,
  setSearchOpen,
  browse,
  performBatch,
  perform,
}: FileBrowserViews['fileOperationDialogs']) {
  return (
    <>
      <Modal
        isOpen={!!batch}
        onClose={() => {
          if (!working) {
            setBatch(undefined);
            setError('');
          }
        }}
        isDismissable={!working}
        isKeyboardDismissDisabled={working}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>
            {batch?.kind === 'download'
              ? translate('files:download')
              : batch?.kind === 'move'
                ? translate('files:move')
                : translate('files:delete')}{' '}
            {batch?.paths.length} {translate('files:items')}
          </ModalHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void performBatch(String(new FormData(e.currentTarget).get('directory') || ''));
            }}
          >
            <ModalBody>
              <ul className="batch-paths">
                {batch?.paths.map((path) => (
                  <li className="file-path" key={path}>
                    {path}
                  </li>
                ))}
              </ul>
              {batch?.kind === 'download' && (
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={overwrite}
                    disabled={working}
                    onChange={(e) => setOverwrite(e.target.checked)}
                  />
                  {translate('files:overwriteRegularFilesWithMatchingNames')}
                </label>
              )}
              {batch?.kind === 'move' && (
                <label className="form-field">
                  {translate('files:remoteDestinationDirectory')}
                  <input
                    className="native-input"
                    name="directory"
                    aria-label={translate('files:remoteDestinationDirectory')}
                    required
                    defaultValue={directory}
                    disabled={working}
                  />
                </label>
              )}
              {batch?.kind === 'delete' && (
                <>
                  <p className="error">{translate('files:theDirectoryAndAllItsContentsWillBe')}</p>
                  {working && (
                    <p role="status" className="file-path">
                      {deleteProgress || translate('files:scanningDeletionScope')}
                    </p>
                  )}
                </>
              )}
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
            </ModalBody>
            <ModalFooter>
              {working && batch?.kind === 'delete' ? (
                <Button variant="light" onPress={() => deletion.current?.cancel()}>
                  {translate('files:stopDeleting')}
                </Button>
              ) : (
                <Button
                  variant="light"
                  isDisabled={working}
                  onPress={() => {
                    setBatch(undefined);
                    setError('');
                  }}
                >
                  {translate('files:cancel')}
                </Button>
              )}
              <Button
                type="submit"
                color={batch?.kind === 'delete' ? 'danger' : 'primary'}
                isLoading={working}
              >
                {batch?.kind === 'download'
                  ? translate('files:selectDownloadDirectory')
                  : batch?.kind === 'move'
                    ? translate('files:move')
                    : translate('files:delete')}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
      {syncOpen && (
        <DirectorySyncDialog
          key={id}
          id={id}
          remote={directory}
          connectionID={connectionID}
          onClose={() => setSyncOpen(false)}
        />
      )}
      {pastePreview && (
        <Suspense fallback={null}>
          <FilePasteDialog
            workspace={id}
            initialPreview={pastePreview}
            onClose={() => setPastePreview(undefined)}
          />
        </Suspense>
      )}
      {logPath && (
        <RemoteLogDialog
          key={`${id}:${logPath}`}
          workspace={id}
          path={logPath}
          visible={visible}
          onClose={() => setLogPath('')}
        />
      )}
      {searchOpen && visible && (
        <Suspense
          fallback={
            <p role="status" className="muted">
              {translate('files:loadingSearch')}
            </p>
          }
        >
          <FileSearchDialog
            key={id}
            workspace={id}
            directory={directory}
            onClose={() => setSearchOpen(false)}
            onOpen={async (match) => {
              if (match.directory) await browse(match.path);
              else await onOpenFile?.(match.path, match.line || 1);
            }}
          />
        </Suspense>
      )}
      <Modal
        isOpen={action?.kind === 'delete'}
        onClose={() => {
          if (!working) {
            setAction(undefined);
            setError('');
          }
        }}
        className="app-dialog"
      >
        <ModalContent>
          <ModalHeader>
            {action?.kind === 'mkdir'
              ? translate('files:newDirectory')
              : translate('files:deleteRemotePaths')}
          </ModalHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void perform(String(new FormData(e.currentTarget).get('name') || ''));
            }}
          >
            <ModalBody>
              {action?.kind === 'delete' ? (
                <p>{translate('files:confirmDeletePath', { path: action.path })}</p>
              ) : (
                <label className="form-field">
                  {translate('files:directoryName')}
                  <input
                    className="native-input"
                    name="name"
                    aria-label={translate('files:directoryName')}
                    required
                    pattern="[^/]+"
                    autoFocus
                  />
                </label>
              )}
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
            </ModalBody>
            <ModalFooter>
              <Button
                variant="light"
                isDisabled={working}
                onPress={() => {
                  setAction(undefined);
                  setError('');
                }}
              >
                {translate('files:cancel')}
              </Button>
              <Button
                type="submit"
                color={action?.kind === 'delete' ? 'danger' : 'primary'}
                isLoading={working}
              >
                {action?.kind === 'delete' ? translate('files:delete') : translate('files:create')}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
    </>
  );
}
