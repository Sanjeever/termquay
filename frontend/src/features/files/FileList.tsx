import { t as translate, currentLocale } from '../../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import { errorMessage, eventError } from '../../lib/errors.ts';
import { Fragment } from 'react';
import { Button, DropdownTrigger, DropdownMenu, DropdownItem } from '../../components/ui';
import { Dropdown } from '../../components/Popover';
import Tooltip from '../../components/Tooltip';
import { StartDownload } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { Entry } from '../../../bindings/github.com/Sanjeever/termquay/internal/files/models';
import Icon from '../../components/Icon';
import { entryMetadata } from './fileTree';
import FileIcon from './FileIcon';
import type { FileBrowserViews } from './useFileBrowser';

function FileMetadata({ entry }: { entry: Entry }) {
  useTranslation();
  return (
    <dl className="file-tooltip">
      {entryMetadata(entry).map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export default function FileList({
  id,
  visible,
  readOnly,
  previewOnClick,
  onPreview,
  onTransfers,
  demoDirectories,
  listView,
  tree,
  selected,
  selection,
  menu,
  setMenu,
  batch,
  setError,
  action,
  setAction,
  working,
  clipboardBusy,
  setLogPath,
  list,
  refreshDirectory,
  rows,
  focusedVisible,
  toggle,
  selectedEntries,
  pick,
  regular,
  copyable,
  fileClipboard,
  batchAction,
  open,
  perform,
  keyDown,
}: FileBrowserViews['fileList']) {
  function transferSelection(entry: Entry) {
    const entries = selection.includes(entry.path) ? selectedEntries : [entry];
    const directory = entry.path.slice(0, entry.path.lastIndexOf('/')) || '/';
    if (
      entries.some(
        (item) =>
          item.symlink ||
          (!item.directory && !item.mode.startsWith('-')) ||
          (item.path.slice(0, item.path.lastIndexOf('/')) || '/') !== directory,
      )
    )
      return;
    return { directory, selected: entries.map((item) => item.name) };
  }
  return (
    <ul
      className={`file-list file-tree${listView ? ' directory-list' : ''}`}
      ref={list}
      role={listView ? 'list' : 'tree'}
      aria-label={translate(listView ? 'files:directoryList' : 'files:remoteDirectoryTree')}
      aria-multiselectable={listView ? undefined : true}
      onContextMenu={(event) => {
        if ((event.target as HTMLElement).closest('[data-tree-path]')) return;
        event.preventDefault();
        setMenu('__panel__');
      }}
    >
      {(action?.kind === 'create' || action?.kind === 'mkdir') && (
        <li role="none" className="file-create-row">
          <form
            className="inline-rename"
            onSubmit={(event) => {
              event.preventDefault();
              void perform(String(new FormData(event.currentTarget).get('name') || ''));
            }}
          >
            <label className="file-create-field">
              <span className="file-path">{action.path}</span>
              <input
                name="name"
                aria-label={translate(
                  action.kind === 'create' ? 'files:newFile' : 'files:newDirectory',
                )}
                required
                pattern="[^/]+"
                autoFocus
                disabled={working}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === 'Escape' && !working) {
                    setAction(undefined);
                    setError('');
                  }
                }}
              />
            </label>
            <Button type="submit" size="sm" isLoading={working}>
              {translate('files:create')}
            </Button>
            <button
              type="button"
              className="icon-button"
              aria-label={translate('files:cancel')}
              disabled={working}
              onClick={() => setAction(undefined)}
            >
              <Icon name="close" width="14" />
            </button>
          </form>
        </li>
      )}
      {rows.map(({ entry, depth, parent, position, siblings }, index) => (
        <Fragment key={entry.path}>
          <Tooltip
            placement="right"
            isDisabled={!visible || menu === entry.path || !!action || !!batch}
            content={<FileMetadata entry={entry} />}
          >
            <li
              role={listView ? 'listitem' : 'treeitem'}
              aria-label={entry.name}
              aria-level={listView ? undefined : depth + 1}
              aria-posinset={position}
              aria-setsize={siblings}
              aria-expanded={
                !listView && entry.directory ? tree.expanded.has(entry.path) : undefined
              }
              aria-selected={listView ? undefined : selection.includes(entry.path)}
              data-tree-path={entry.path}
              data-file-drop-target={readOnly || demoDirectories || !visible ? undefined : true}
              data-workspace-id={demoDirectories ? undefined : id}
              data-remote-directory={
                demoDirectories ? undefined : entry.directory ? entry.path : parent
              }
              tabIndex={focusedVisible ? (selected === entry.path ? 0 : -1) : index === 0 ? 0 : -1}
              style={{ paddingInlineStart: 4 + depth * 14 }}
              className={`${selection.includes(entry.path) ? 'selected' : ''}${tree.recentPaths.has(entry.path) ? ' file-uploaded' : ''}`}
              onKeyDown={(e) => keyDown(e, entry, index)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (!selection.includes(entry.path)) pick(entry.path);
                setMenu(entry.path);
              }}
            >
              {!listView &&
                (entry.directory ? (
                  <button
                    className="tree-expand"
                    tabIndex={-1}
                    aria-label={translate('files:directory', {
                      value1: tree.expanded.has(entry.path)
                        ? translate('connections:collapse')
                        : translate('connections:expand'),
                      value2: entry.path,
                    })}
                    aria-expanded={tree.expanded.has(entry.path)}
                    onClick={() => toggle(entry.path)}
                  >
                    <Icon
                      name="chevron"
                      width="11"
                      height="11"
                      style={{
                        transform: tree.expanded.has(entry.path) ? 'rotate(90deg)' : undefined,
                      }}
                    />
                  </button>
                ) : (
                  <span className="tree-expand" />
                ))}
              {action?.kind === 'rename' && action.path === entry.path ? (
                <form
                  className="inline-rename"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void perform(String(new FormData(e.currentTarget).get('name')));
                  }}
                >
                  <input
                    aria-label={translate('files:newName')}
                    name="name"
                    defaultValue={entry.name}
                    required
                    pattern="[^/]+"
                    autoFocus
                    disabled={working}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setAction(undefined);
                        setError('');
                      }
                    }}
                  />
                  <Button type="submit" size="sm" isLoading={working}>
                    {translate('files:save')}
                  </Button>
                  <button
                    aria-label={translate('files:cancelRename')}
                    type="button"
                    onClick={() => {
                      setAction(undefined);
                      setError('');
                    }}
                  >
                    <Icon name="close" width="14" />
                  </button>
                </form>
              ) : (
                <>
                  <button
                    className="file-name"
                    tabIndex={-1}
                    aria-pressed={selection.includes(entry.path)}
                    onClick={(e) => {
                      pick(entry.path, e.ctrlKey || e.metaKey, e.shiftKey);
                      if (
                        previewOnClick &&
                        onPreview &&
                        regular(entry) &&
                        !e.ctrlKey &&
                        !e.metaKey &&
                        !e.shiftKey &&
                        e.detail === 1
                      ) {
                        setError('');
                        void onPreview(entry).catch(setError);
                      }
                      if (
                        !listView &&
                        entry.directory &&
                        !e.ctrlKey &&
                        !e.metaKey &&
                        !e.shiftKey &&
                        e.detail < 2
                      )
                        void tree.expand(entry.path).catch((error) => setError(error));
                    }}
                    onDoubleClick={() => {
                      if (listView || !entry.directory) void open(entry);
                    }}
                  >
                    <FileIcon {...entry} expanded={!listView && tree.expanded.has(entry.path)} />
                    <span className="file-entry-name">{entry.name}</span>
                    {entry.symlink && (
                      <span className="file-link-target">
                        → {entry.link_target || translate('files:cannotReadDestination')}
                      </span>
                    )}
                  </button>
                  <span className="file-metadata file-entry-size">
                    {entry.directory
                      ? listView
                        ? '—'
                        : ''
                      : entry.size.toLocaleString(currentLocale())}
                  </span>
                  <span className="file-metadata file-entry-modified">
                    {new Date(entry.modified).toLocaleDateString(currentLocale())}
                  </span>
                  {!listView && <span className="file-metadata">{entry.mode}</span>}
                  <Dropdown
                    isOpen={menu === entry.path}
                    onOpenChange={(open) => setMenu(open ? entry.path : '')}
                  >
                    <DropdownTrigger>
                      <button
                        className="icon-button row-menu"
                        aria-label={translate('files:actions', { value1: entry.name })}
                      >
                        <Icon name="more" width="16" />
                      </button>
                    </DropdownTrigger>
                    <DropdownMenu
                      aria-label={translate('files:actions', { value1: entry.name })}
                      disabledKeys={
                        readOnly
                          ? ['move', 'rename', 'delete']
                          : working
                            ? [
                                'open',
                                'image',
                                'text',
                                'log',
                                'download',
                                'move',
                                'rename',
                                'delete',
                              ]
                            : demoDirectories
                              ? ['image', 'log', 'download', 'move', 'rename', 'delete']
                              : []
                      }
                      onAction={(key) => {
                        if (
                          demoDirectories &&
                          ['image', 'log', 'download', 'move', 'rename', 'delete'].includes(
                            String(key),
                          )
                        )
                          return;
                        setError('');
                        const multiple =
                          selectedEntries.length > 1 && selection.includes(entry.path);
                        if (key === 'log') setLogPath(entry.path);
                        if (key === 'open') void open(entry);
                        if (key === 'refresh') void refreshDirectory(entry.path);
                        if (key === 'create' || key === 'mkdir')
                          setAction({ kind: key, path: entry.path });
                        if (key === 'image') void open(entry, 'image');
                        if (key === 'text') void open(entry, 'text');
                        if (key === 'transfers') {
                          const request = transferSelection(entry);
                          if (request) onTransfers?.(request.directory, request.selected);
                        }
                        if (key === 'download') {
                          if (multiple) batchAction('download', entry);
                          else StartDownload(id, entry.path).catch((e) => setError(e));
                        }
                        if (key === 'move' || key === 'delete') batchAction(key, entry);
                        if (key === 'copy')
                          navigator.clipboard.writeText(entry.path).catch((e) => setError(e));
                        if (key === 'copyFiles') void fileClipboard(true, entry);
                        if (key === 'pasteFiles') void fileClipboard(false, undefined, entry.path);
                        if (key === 'rename') setAction({ kind: 'rename', path: entry.path });
                      }}
                    >
                      <DropdownItem key="open">{translate('files:open')}</DropdownItem>
                      <DropdownItem key="refresh" className={!entry.directory ? 'hidden' : ''}>
                        {translate('files:refreshDirectory')}
                      </DropdownItem>
                      <DropdownItem
                        key="create"
                        className={!entry.directory ? 'hidden' : ''}
                        isDisabled={readOnly || working || !!demoDirectories}
                      >
                        {translate('files:newFile')}
                      </DropdownItem>
                      <DropdownItem
                        key="mkdir"
                        className={!entry.directory ? 'hidden' : ''}
                        isDisabled={readOnly || working || !!demoDirectories}
                      >
                        {translate('files:newDirectory')}
                      </DropdownItem>
                      <DropdownItem
                        key="transfers"
                        isDisabled={!onTransfers || !transferSelection(entry)}
                      >
                        {translate('files:openInFileTransfers')}
                      </DropdownItem>
                      <DropdownItem key="image" className={entry.directory ? 'hidden' : ''}>
                        {translate('files:previewAsImage')}
                      </DropdownItem>
                      <DropdownItem key="text" className={entry.directory ? 'hidden' : ''}>
                        {translate('files:openAsText')}
                      </DropdownItem>
                      <DropdownItem key="log" isDisabled={!regular(entry)}>
                        {translate('files:viewLogsLargeFile')}
                      </DropdownItem>
                      <DropdownItem
                        key="download"
                        isDisabled={
                          selection.includes(entry.path)
                            ? !selectedEntries.every(regular)
                            : !regular(entry)
                        }
                      >
                        {translate('files:download')}
                      </DropdownItem>
                      <DropdownItem
                        key="move"
                        isDisabled={
                          selection.includes(entry.path)
                            ? selectedEntries.some((e) => !regular(e) && !e.directory && !e.symlink)
                            : !regular(entry) && !entry.directory && !entry.symlink
                        }
                      >
                        {translate('files:moveToDirectory')}
                      </DropdownItem>
                      <DropdownItem key="copy">{translate('files:copyFullPath')}</DropdownItem>
                      <DropdownItem
                        key="copyFiles"
                        isDisabled={
                          working ||
                          clipboardBusy ||
                          !!demoDirectories ||
                          !(selection.includes(entry.path)
                            ? selectedEntries.every(copyable)
                            : copyable(entry))
                        }
                      >
                        {translate('files:copy')}
                      </DropdownItem>
                      <DropdownItem
                        key="pasteFiles"
                        className={!entry.directory ? 'hidden' : ''}
                        isDisabled={readOnly || working || clipboardBusy || !!demoDirectories}
                      >
                        {translate('files:pasteFiles')}
                      </DropdownItem>
                      <DropdownItem
                        key="rename"
                        isDisabled={selectedEntries.length > 1 && selection.includes(entry.path)}
                      >
                        {translate('files:rename')}
                      </DropdownItem>
                      <DropdownItem key="delete" color="danger">
                        {translate('files:delete')}
                      </DropdownItem>
                    </DropdownMenu>
                  </Dropdown>
                </>
              )}
            </li>
          </Tooltip>
          {!listView && entry.directory && tree.expanded.has(entry.path) && (
            <>
              {tree.nodes[entry.path]?.loading && (
                <li
                  role="none"
                  className="tree-message"
                  style={{ paddingInlineStart: 22 + (depth + 1) * 14 }}
                >
                  <span role="status">{translate('files:reading')}</span>
                </li>
              )}
              {errorMessage(eventError(tree.nodes[entry.path])) && (
                <li
                  role="none"
                  className="tree-message error"
                  style={{ paddingInlineStart: 22 + (depth + 1) * 14 }}
                >
                  <details>
                    <summary>{translate('files:couldNotReadDirectory')}</summary>
                    {errorMessage(eventError(tree.nodes[entry.path]))}
                  </details>
                  <button
                    aria-label={translate('files:retryReading', { value1: entry.path })}
                    onClick={() => void tree.read(entry.path, true).catch(() => {})}
                  >
                    {translate('files:retry')}
                  </button>
                </li>
              )}
              {!tree.nodes[entry.path]?.loading &&
                !errorMessage(eventError(tree.nodes[entry.path])) &&
                tree.nodes[entry.path]?.entries?.length === 0 && (
                  <li
                    role="none"
                    className="tree-message"
                    style={{ paddingInlineStart: 22 + (depth + 1) * 14 }}
                  >
                    {translate('files:emptyDirectory')}
                  </li>
                )}
            </>
          )}
        </Fragment>
      ))}
    </ul>
  );
}
