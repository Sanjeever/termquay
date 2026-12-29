import { t as translate } from '../../i18n/index.ts';
import { nativeDrivePath, sftpPath } from './remotePath';
import { Fragment } from 'react';
import { DropdownTrigger, DropdownMenu, DropdownItem } from '../../components/ui';
import { Dropdown } from '../../components/Popover';
import Tooltip from '../../components/Tooltip';
import Icon from '../../components/Icon';
import type { FileBrowserViews } from './useFileBrowser';

export default function DirectoryToolbar({
  readOnly,
  demoDirectories,
  pathInputRef,
  directory,
  listView,
  setListView,
  selected,
  setSelection,
  anchor,
  loading,
  pathDraft,
  setPathDraft,
  working,
  clipboardBusy,
  clipboardCopied,
  history,
  bookmarks,
  bookmarkSaving,
  load,
  browse,
  refreshDirectory,
  visibleEntries,
  focusedVisible,
  focusEntry,
  fileClipboard,
  toggleBookmark,
}: FileBrowserViews['directoryToolbar']) {
  const parent = directory.slice(0, directory.lastIndexOf('/')) || '/';
  const pathParts = directory.split('/').filter(Boolean);
  return (
    <>
      <div className="file-toolbar">
        <Tooltip content={translate('files:previousDirectory')}>
          <button
            className="icon-button"
            aria-label={translate('files:previousDirectory')}
            disabled={loading || history.index <= 0}
            onClick={() => void browse(history.paths[history.index - 1], history.index - 1)}
          >
            <Icon name="back" width="15" />
          </button>
        </Tooltip>
        <Tooltip content={translate('files:nextDirectory')}>
          <button
            className="icon-button"
            aria-label={translate('files:nextDirectory')}
            disabled={loading || history.index >= history.paths.length - 1}
            onClick={() => void browse(history.paths[history.index + 1], history.index + 1)}
          >
            <Icon name="chevron" width="15" />
          </button>
        </Tooltip>
        <Tooltip content={translate('files:parentDirectory')}>
          <button
            className="icon-button"
            aria-label={translate('files:parentDirectory')}
            disabled={loading || directory === '/'}
            onClick={() => void browse(parent)}
          >
            <Icon name="up" width="15" />
          </button>
        </Tooltip>
        <Tooltip content={translate('files:refreshDirectory')}>
          <button
            className="icon-button"
            aria-label={translate('files:refreshDirectory')}
            disabled={loading}
            onClick={() => void refreshDirectory()}
          >
            <Icon name="refresh" width="15" />
          </button>
        </Tooltip>
        <Dropdown>
          <DropdownTrigger>
            <Tooltip content={translate('files:directoryBookmarks')}>
              <button
                className="icon-button"
                disabled={bookmarkSaving || !directory}
                aria-label={translate('files:directoryBookmarks')}
              >
                <Icon name="bookmark" width="15" />
              </button>
            </Tooltip>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('files:directoryBookmarks')}
            items={[
              {
                key: 'toggle',
                name: bookmarks.includes(directory)
                  ? translate('files:removeCurrentDirectoryBookmark')
                  : translate('files:bookmarkCurrentDirectory'),
              },
              ...bookmarks.map((path) => ({ key: path, name: path })),
            ]}
            onAction={(key) => {
              if (key === 'toggle') void toggleBookmark();
              else void browse(String(key));
            }}
          >
            {(item) => <DropdownItem key={item.key}>{item.name}</DropdownItem>}
          </DropdownMenu>
        </Dropdown>
        <Tooltip content={translate('files:pasteFiles')}>
          <button
            className={`icon-button${clipboardCopied ? ' clipboard-ready' : ''}`}
            aria-label={translate('files:pasteFiles')}
            disabled={readOnly || !directory || working || clipboardBusy || !!demoDirectories}
            onClick={() => void fileClipboard(false)}
          >
            <Icon name="paste" width="15" />
          </button>
        </Tooltip>
        <Tooltip content={translate('files:directoryList')}>
          <button
            className="icon-button"
            aria-label={translate('files:directoryList')}
            aria-pressed={listView}
            onClick={() => {
              setListView(!listView);
              setSelection([]);
              anchor.current = '';
              void load(directory, undefined, listView);
            }}
          >
            <Icon name="list" width="16" />
          </button>
        </Tooltip>
      </div>
      <form
        className="path-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (pathDraft === undefined) return;
          void browse(sftpPath(pathDraft));
          setPathDraft(undefined);
        }}
      >
        <Dropdown>
          <DropdownTrigger>
            <Tooltip content={translate('files:parentDirectories')}>
              <button
                type="button"
                className="icon-button"
                aria-label={translate('files:parentDirectories')}
                disabled={!pathParts.length}
              >
                <Icon name="files" width="14" />
              </button>
            </Tooltip>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('files:parentDirectories')}
            onAction={(key) => void browse(String(key))}
          >
            {Array.from({ length: pathParts.length }, (_, index) => {
              const path = `/${pathParts.slice(0, index).join('/')}`;
              return <DropdownItem key={path}>{path}</DropdownItem>;
            })}
          </DropdownMenu>
        </Dropdown>
        {pathParts.length > 0 && (
          <div className="path-crumbs">
            {pathParts.length > 3 && <span aria-hidden="true">…</span>}
            {pathParts.slice(-3).map((part, index, parts) => {
              const depth = pathParts.length - parts.length + index + 1;
              const path = '/' + pathParts.slice(0, depth).join('/');
              const current = depth === pathParts.length;
              return (
                <Fragment key={path}>
                  <Icon name="chevron" width="11" />
                  <Tooltip content={path}>
                    <button
                      type="button"
                      aria-label={path}
                      aria-current={current ? 'location' : undefined}
                      onClick={(event) => {
                        if (current) event.currentTarget.form?.querySelector('input')?.focus();
                        else void browse(path);
                      }}
                    >
                      {part}
                    </button>
                  </Tooltip>
                </Fragment>
              );
            })}
          </div>
        )}
        <input
          ref={pathInputRef}
          data-remote-path-input=""
          aria-label={translate('files:remoteDirectory')}
          value={pathDraft ?? nativeDrivePath(directory)}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          onChange={(event) => setPathDraft(event.target.value)}
          onFocus={(event) => event.target.select()}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Escape' && pathDraft !== undefined) {
              event.preventDefault();
              setPathDraft(undefined);
            }
            if (event.key === 'ArrowDown' && pathDraft === undefined && visibleEntries.length) {
              event.preventDefault();
              focusEntry(focusedVisible ? selected : visibleEntries[0].path);
            }
          }}
          onBlur={() => setPathDraft(undefined)}
        />
        {pathParts.length > 0 && <Icon name="edit" width="13" className="path-edit-icon" />}
      </form>
    </>
  );
}
