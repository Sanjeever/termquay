import { t as translate } from '../../i18n/index.ts';
import { errorMessage, eventError } from '../../lib/errors.ts';
import { DropdownTrigger, DropdownMenu, DropdownItem } from '../../components/ui';
import { Dropdown } from '../../components/Popover';
import Icon from '../../components/Icon';
import Tooltip from '../../components/Tooltip';
import type { FileBrowserViews } from './useFileBrowser';

export default function FileSelection({
  readOnly,
  demoDirectories,
  setSelection,
  results,
  setResults,
  working,
  clipboardBusy,
  visibleEntries,
  selectedEntries,
  regular,
  copyable,
  fileClipboard,
  batchAction,
}: FileBrowserViews['fileSelection']) {
  return (
    <>
      <div className="file-selection" hidden={!selectedEntries.length}>
        <label>
          <input
            type="checkbox"
            aria-label={translate('files:selectAllVisibleFiles')}
            checked={!!visibleEntries.length && selectedEntries.length === visibleEntries.length}
            onChange={(e) =>
              setSelection(e.target.checked ? visibleEntries.map((e) => e.path) : [])
            }
          />
          {selectedEntries.length} {translate('files:items')}
        </label>
        <Tooltip content={translate('files:copy')}>
          <button
            className="icon-button"
            aria-label={translate('files:copy')}
            disabled={
              working || clipboardBusy || !!demoDirectories || !selectedEntries.every(copyable)
            }
            onClick={() => void fileClipboard(true)}
          >
            <Icon name="copy" width="15" />
          </button>
        </Tooltip>
        <Tooltip content={translate('files:download')}>
          <button
            className="icon-button"
            aria-label={translate('files:download')}
            disabled={working || !!demoDirectories || !selectedEntries.every(regular)}
            onClick={() => batchAction('download')}
          >
            <Icon name="download" width="15" />
          </button>
        </Tooltip>
        <Dropdown>
          <DropdownTrigger>
            <button className="icon-button" aria-label={translate('files:selectedFileActions')}>
              <Icon name="more" width="15" />
            </button>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('files:selectedFileActions')}
            disabledKeys={
              working || demoDirectories || readOnly
                ? ['move', 'delete']
                : selectedEntries.some((e) => !regular(e) && !e.directory && !e.symlink)
                  ? ['move']
                  : []
            }
            onAction={(key) => batchAction(key as 'move' | 'delete')}
          >
            <DropdownItem key="move">{translate('files:move')}</DropdownItem>
            <DropdownItem key="delete" color="danger">
              {translate('files:delete')}
            </DropdownItem>
          </DropdownMenu>
        </Dropdown>
        <Tooltip content={translate('files:clearSelection')}>
          <button
            className="icon-button"
            aria-label={translate('files:clearSelection')}
            onClick={() => setSelection([])}
          >
            <Icon name="close" width="15" />
          </button>
        </Tooltip>
      </div>
      {!!results.length && (
        <details className="file-results" open>
          <summary>
            {translate('files:batchOperationResults')}
            <button
              aria-label={translate('files:closeBatchResults')}
              onClick={(e) => {
                e.preventDefault();
                setResults([]);
              }}
            >
              ×
            </button>
          </summary>
          {results.map((result, index) => (
            <p
              key={index}
              className={['failed', 'not_run'].includes(result.state) ? 'error' : 'muted'}
            >
              {
                (
                  {
                    done: translate('files:completed'),
                    queued: translate('files:queued'),
                    failed: translate('files:failed'),
                    skipped: translate('files:skipped'),
                    not_run: translate('files:notExecuted'),
                  } as Record<string, string>
                )[result.state]
              }{' '}
              · {result.path}
              {errorMessage(eventError(result)) && ` · ${errorMessage(eventError(result))}`}
            </p>
          ))}
        </details>
      )}
    </>
  );
}
