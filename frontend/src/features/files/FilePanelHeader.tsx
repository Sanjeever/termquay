import { t as translate } from '../../i18n/index.ts';
import { DropdownTrigger, DropdownMenu, DropdownItem } from '../../components/ui';
import { Dropdown } from '../../components/Popover';
import Tooltip from '../../components/Tooltip';
import Icon from '../../components/Icon';
import type { FileBrowserViews } from './useFileBrowser';

export default function FilePanelHeader({
  id,
  readOnly,
  onToggleReadOnly,
  changingMode,
  previewOnClick,
  onTogglePreview,
  onClose,
  followDirectory,
  onFollowDirectory,
  directoryFollowStatus,
  onEnableDirectoryReporting,
  onTerminalDirectory,
  onTransfers,
  demoDirectories,
  directory,
  menu,
  setMenu,
  setError,
  setAction,
  working,
  filter,
  filterOpen,
  setFilterOpen,
  sort,
  setSort,
  descending,
  setDescending,
  showHidden,
  setShowHidden,
  setSyncOpen,
  refreshDirectory,
  fileClipboard,
}: FileBrowserViews['filePanelHeader']) {
  return (
    <>
      <div className="sidebar-heading file-heading">
        <h2>{translate('files:files')}</h2>
        {onToggleReadOnly && (
          <Tooltip
            content={
              readOnly
                ? translate('files:fileBrowsingModeAllowWrites')
                : translate('files:toggleFileBrowsingMode')
            }
          >
            <button
              className="icon-button"
              aria-label={
                readOnly
                  ? translate('files:fileBrowsingModeAllowWrites')
                  : translate('files:toggleFileBrowsingMode')
              }
              aria-pressed={readOnly}
              disabled={changingMode || working}
              onClick={onToggleReadOnly}
            >
              <Icon name={readOnly ? 'eye' : 'edit'} width="15" />
            </button>
          </Tooltip>
        )}
        {onFollowDirectory && (
          <Tooltip content={translate('files:followTerminalDirectory')}>
            <button
              className="icon-button"
              aria-label={translate('files:followTerminalDirectory')}
              aria-pressed={!!followDirectory}
              disabled={!!demoDirectories}
              onClick={onFollowDirectory}
            >
              <Icon name="tunnel" width="15" />
            </button>
          </Tooltip>
        )}
        <Dropdown>
          <DropdownTrigger>
            <button
              className="icon-button"
              aria-label={translate('files:newItem')}
              disabled={readOnly || !directory || !!demoDirectories}
            >
              <Icon name="plus" width="15" />
            </button>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('files:newItem')}
            onAction={(key) => {
              setError('');
              setAction({ kind: key as 'create' | 'mkdir', path: directory });
            }}
          >
            <DropdownItem key="create">{translate('files:newFile')}</DropdownItem>
            <DropdownItem key="mkdir">{translate('files:newDirectory')}</DropdownItem>
          </DropdownMenu>
        </Dropdown>
        <Tooltip content={translate('files:filterFiles')}>
          <button
            className="icon-button"
            aria-label={translate('files:filterFiles')}
            aria-pressed={filterOpen || !!filter}
            onClick={() => setFilterOpen((value) => !value)}
          >
            <Icon name="search" width="15" />
          </button>
        </Tooltip>
        <Dropdown
          isOpen={menu === '__panel__'}
          onOpenChange={(open) => setMenu(open ? '__panel__' : '')}
        >
          <DropdownTrigger>
            <Tooltip content={translate('files:fileViewOptions')}>
              <button className="icon-button" aria-label={translate('files:fileViewOptions')}>
                <Icon name="more" width="15" />
              </button>
            </Tooltip>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('files:fileViewOptions')}
            disabledKeys={
              demoDirectories
                ? ['upload', 'transfers', 'terminal', 'sync']
                : readOnly || !directory
                  ? ['upload']
                  : []
            }
            onAction={(key) => {
              if (key === 'refresh') void refreshDirectory();
              if (key === 'create' || key === 'mkdir') setAction({ kind: key, path: directory });
              if (key === 'paste') void fileClipboard(false);
              if (key === 'upload')
                window.dispatchEvent(
                  new CustomEvent('termquay:choose-upload', { detail: { id, directory } }),
                );
              if (key === 'transfers') onTransfers?.(directory, []);
              if (key === 'terminal') onTerminalDirectory?.(directory);
              if (key === 'sync') setSyncOpen(true);
              if (key === 'copy')
                navigator.clipboard.writeText(directory).catch((error) => setError(error));
              if (key === 'hidden') setShowHidden((value) => !value);
              if (key === 'preview') onTogglePreview?.();
              if (key === 'direction') setDescending((value) => !value);
              if (['name', 'modified', 'size'].includes(String(key))) setSort(String(key));
            }}
          >
            <DropdownItem key="refresh">{translate('files:refreshDirectory')}</DropdownItem>
            <DropdownItem
              key="create"
              isDisabled={readOnly || working || !directory || !!demoDirectories}
            >
              {translate('files:newFile')}
            </DropdownItem>
            <DropdownItem
              key="mkdir"
              isDisabled={readOnly || working || !directory || !!demoDirectories}
            >
              {translate('files:newDirectory')}
            </DropdownItem>
            <DropdownItem
              key="paste"
              isDisabled={readOnly || working || !directory || !!demoDirectories}
            >
              {translate('files:pasteFiles')}
            </DropdownItem>
            <DropdownItem key="upload" showDivider>
              {translate('files:uploadFiles')}
            </DropdownItem>
            <DropdownItem
              key="name"
              closeOnSelect={false}
              endContent={sort === 'name' ? '✓' : null}
            >
              {translate('files:sortByName')}
            </DropdownItem>
            <DropdownItem
              key="modified"
              closeOnSelect={false}
              endContent={sort === 'modified' ? '✓' : null}
            >
              {translate('files:sortByModificationTime')}
            </DropdownItem>
            <DropdownItem
              key="size"
              closeOnSelect={false}
              endContent={sort === 'size' ? '✓' : null}
            >
              {translate('files:sortBySize')}
            </DropdownItem>
            <DropdownItem key="direction" closeOnSelect={false}>
              {descending
                ? translate('files:switchToAscending')
                : translate('files:switchToDescending')}
            </DropdownItem>
            <DropdownItem
              key="hidden"
              closeOnSelect={false}
              endContent={showHidden ? '✓' : null}
              aria-label={translate('files:showHiddenFiles', {
                value1: showHidden ? translate('files:enabled') : translate('files:disabled'),
              })}
            >
              {translate('files:showHiddenFiles2')}
            </DropdownItem>
            {onTogglePreview && (
              <DropdownItem key="preview" endContent={previewOnClick ? '✓' : null}>
                {translate('files:singleClickPreview')}
              </DropdownItem>
            )}
            <DropdownItem key="transfers" isDisabled={!directory || !onTransfers}>
              {translate('files:fileTransfers')}
            </DropdownItem>
            <DropdownItem key="terminal" isDisabled={!directory}>
              {translate('files:locateDirectoryInTerminal')}
            </DropdownItem>
            <DropdownItem key="copy" isDisabled={!directory}>
              {translate('files:copyCurrentDirectoryPath')}
            </DropdownItem>
            <DropdownItem key="sync" isDisabled={!directory}>
              {translate('files:directorySync')}
            </DropdownItem>
          </DropdownMenu>
        </Dropdown>
        <Tooltip content={translate('files:collapseFilePanel')}>
          <button
            className="icon-button"
            aria-label={translate('files:collapseFilePanel')}
            onClick={onClose}
          >
            <Icon name="close" width="15" />
          </button>
        </Tooltip>
      </div>
      {followDirectory && directoryFollowStatus && directoryFollowStatus !== 'ready' && (
        <div className="file-follow-status">
          <span role="status">
            {translate(
              directoryFollowStatus === 'inactive'
                ? 'files:selectTerminalToFollow'
                : directoryFollowStatus === 'inserted'
                  ? 'files:directorySetupInserted'
                  : 'files:waitingForTerminalDirectory',
            )}
          </span>
          {onEnableDirectoryReporting && directoryFollowStatus === 'waiting' && (
            <button className="session-tool" onClick={onEnableDirectoryReporting}>
              {translate('terminal:enableDirectoryReporting')}
            </button>
          )}
        </div>
      )}
    </>
  );
}
