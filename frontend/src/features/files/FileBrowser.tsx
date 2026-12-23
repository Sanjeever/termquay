import { t as translate } from '../../i18n/index.ts';
import { errorMessage } from '../../lib/errors.ts';
import ErrorNotice from '../../components/ErrorNotice';
import FilePanelHeader from './FilePanelHeader';
import DirectoryToolbar from './DirectoryToolbar';
import FileList from './FileList';
import FileSelection from './FileSelection';
import FileOperationDialogs from './FileOperationDialogs';
import useFileBrowser, { type FileBrowserProps } from './useFileBrowser';

export default function FileBrowser(props: FileBrowserProps) {
  const {
    panel,
    readOnly,
    demoDirectories,
    visible,
    id,
    directory,
    refreshDirectory,
    fileClipboard,
    batch,
    action,
    error,
    setError,
    directoryFailure,
    load,
    filterOpen,
    filter,
    setFilter,
    setFilterOpen,
    onOpenFile,
    setSearchOpen,
    loading,
    listView,
    sort,
    descending,
    setDescending,
    setSort,
    root,
    visibleEntries,
    filePanelHeader,
    directoryToolbar,
    fileList,
    fileSelection,
    fileOperationDialogs,
  } = useFileBrowser(props);
  return (
    <aside
      ref={panel}
      className="file-panel"
      hidden={!visible}
      aria-label={translate('files:remoteFiles')}
      data-file-drop-target={
        readOnly || demoDirectories || !visible || !directory ? undefined : true
      }
      data-workspace-id={demoDirectories ? undefined : id}
      data-remote-directory={demoDirectories ? undefined : directory}
      onKeyDownCapture={(event) => {
        if (
          event.key === 'F5' &&
          !(event.target as HTMLElement).closest('input,textarea,[role=menu]')
        ) {
          event.preventDefault();
          event.stopPropagation();
          void refreshDirectory();
          return;
        }
        if (
          event.nativeEvent.isComposing ||
          event.repeat ||
          event.altKey ||
          !(event.ctrlKey || event.metaKey) ||
          !['c', 'v'].includes(event.key.toLowerCase()) ||
          (event.target as HTMLElement).closest(
            'input,textarea,select,[contenteditable=true],[role=dialog],[role=menu]',
          ) ||
          window.getSelection()?.toString()
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        void fileClipboard(event.key.toLowerCase() === 'c');
      }}
    >
      <FilePanelHeader {...filePanelHeader} />
      <DirectoryToolbar {...directoryToolbar} />
      {!batch && (!action || action.kind === 'rename') && (
        <ErrorNotice message={error} onDismiss={() => setError('')} className="file-error" />
      )}
      {directoryFailure && (
        <ErrorNotice message={errorMessage(directoryFailure.message)} className="file-error">
          <button className="session-tool" onClick={() => void load(directoryFailure.path)}>
            {translate('files:retryReadingDirectory')}
          </button>
        </ErrorNotice>
      )}
      <div className="file-filters" hidden={!filterOpen && !filter}>
        <input
          aria-label={translate(
            listView
              ? 'files:filterCurrentDirectory'
              : 'files:filterFileNamesInExpandedDirectories',
          )}
          placeholder={translate(
            listView ? 'files:filterCurrentDirectory' : 'files:filterExpandedDirectories',
          )}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
              setFilter('');
              setFilterOpen(false);
            }
          }}
        />
        <button
          className="session-tool"
          disabled={!directory || !!demoDirectories || !onOpenFile}
          onClick={() => setSearchOpen(true)}
        >
          {translate('files:recursiveSearch')}
        </button>
      </div>
      {(loading || root?.loading) && (
        <p className="muted" role="status">
          {translate('files:reading')}
        </p>
      )}
      {listView && (
        <div
          className="directory-list-headings"
          role="group"
          aria-label={translate('files:fileViewOptions')}
        >
          {(
            [
              ['name', 'files:name'],
              ['size', 'files:size'],
              ['modified', 'files:modifiedAt'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={sort === key}
              aria-label={translate('connections:sortBy', {
                value1: translate(label),
                value2: translate(
                  sort === key && !descending ? 'connections:descending' : 'connections:ascending',
                ),
              })}
              onClick={() => {
                setDescending(sort === key && !descending);
                setSort(key);
              }}
            >
              {translate(label)}
              {sort === key && <span aria-hidden="true">{descending ? ' ↓' : ' ↑'}</span>}
            </button>
          ))}
        </div>
      )}
      <FileList {...fileList} />
      <FileSelection {...fileSelection} />
      {root?.entries && !root.loading && !loading && !error && visibleEntries.length === 0 && (
        <p className="sidebar-empty">
          {root.entries.length === 0
            ? translate('files:emptyDirectory')
            : filter
              ? translate('files:noMatchingFiles')
              : translate('files:noVisibleFiles')}
        </p>
      )}
      <FileOperationDialogs {...fileOperationDialogs} />
    </aside>
  );
}
