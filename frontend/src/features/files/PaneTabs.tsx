import { t as translate } from '../../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import { useLayoutEffect, useRef } from 'react';
import { Pin, ChevronDown } from 'lucide-react';
import { Dropdown } from '../../components/Popover';
import { DropdownTrigger, DropdownMenu, DropdownItem } from '../../components/ui';
import FileIcon from './FileIcon';
import Tooltip from '../../components/Tooltip';
import Icon from '../../components/Icon';
import { commandAttentionLabels, type CommandAttention } from '../terminal/commandAttention';

export default function PaneTabs({
  pane,
  items,
  solo = false,
  selected,
  focused,
  hidden,
  column,
  row = 1,
  stacked = false,
  creating,
  onSelect,
  onDragTab,
  onClose,
  onNew,
  shells,
  onShell,
  onPin,
  onKeepPreview,
  onSplit,
  splitDirections = ['columns', 'rows'],
  numbered = false,
  newShortcut,
  closeShortcut,
}: {
  pane: number;
  solo?: boolean;
  items: {
    id: string;
    label: string;
    context?: string;
    directory?: string;
    terminal: boolean;
    dirty?: boolean;
    pinned?: boolean;
    preview?: boolean;
    closingDisabled?: boolean;
    attention?: CommandAttention;
  }[];
  selected: string;
  focused: boolean;
  hidden: boolean;
  column: number | string;
  row?: number;
  stacked?: boolean;
  creating: boolean;
  onSelect(id: string): void;
  onDragTab?(id: string): void;
  onClose(id: string): void;
  onNew(): void;
  shells?: { id: string; label: string }[];
  onShell?(shell: string): void;
  onPin?(id: string): void;
  onKeepPreview?(): void;
  onSplit?(direction: 'rows' | 'columns'): void;
  splitDirections?: readonly ('rows' | 'columns')[];
  numbered?: boolean;
  newShortcut: string;
  closeShortcut: string;
}) {
  useTranslation();
  const list = useRef<HTMLDivElement>(null);
  const activeIndex = items.findIndex((item) => item.id === selected);
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected=true]')?.parentElement?.scrollIntoView({
      inline: 'nearest',
      block: 'nearest',
    });
  }, [selected, activeIndex]);
  const paneName = translate(pane === 0 ? 'files:main' : stacked ? 'files:bottom' : 'files:right');
  return (
    <div
      className={`inner-tabs pane-tabs ${focused ? 'focused-pane' : ''}`}
      ref={list}
      role={solo ? 'group' : 'tablist'}
      aria-label={
        numbered
          ? translate('files:numberedPaneTabs', { number: pane + 1 })
          : translate('files:paneTabs', { value1: paneName })
      }
      hidden={hidden}
      style={{ gridColumn: column, gridRow: row }}
      onKeyDown={(e) => {
        if (
          e.nativeEvent.isComposing ||
          (e.target as HTMLElement).getAttribute('role') !== 'tab' ||
          !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)
        )
          return;
        e.preventDefault();
        const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]'));
        const index = tabs.indexOf(e.target as HTMLElement);
        const next =
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? items.length - 1
              : (index + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
        onSelect(items[next].id);
        requestAnimationFrame(() => tabs[next]?.focus());
      }}
    >
      {!solo &&
        items.map((item) => (
          <div
            key={item.id}
            className={selected === item.id ? 'selected' : ''}
            onMouseDown={(event) => {
              if (event.button === 1) event.preventDefault();
            }}
            onAuxClick={(event) => {
              if (event.button !== 1) return;
              event.preventDefault();
              event.stopPropagation();
              if (!item.closingDisabled) onClose(item.id);
            }}
          >
            <Tooltip content={item.terminal ? item.directory || item.label : item.id}>
              <button
                role="tab"
                draggable={!!onDragTab}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('application/x-termquay-pane', 'move');
                  onDragTab?.(item.id);
                }}
                onDragEnd={() => onDragTab?.('')}
                aria-label={item.terminal ? item.label : item.id}
                aria-selected={selected === item.id}
                aria-description={item.preview ? translate('files:previewTab') : undefined}
                tabIndex={selected === item.id ? 0 : -1}
                onClick={() => onSelect(item.id)}
                onDoubleClick={item.preview ? onKeepPreview : undefined}
              >
                {item.terminal ? (
                  <Icon name="terminal" width="14" />
                ) : (
                  <FileIcon name={item.label} directory={false} symlink={false} mode="" />
                )}
                <span className="pane-tab-label" data-preview={item.preview}>
                  {item.label}
                </span>
                {item.context && <span className="pane-tab-context">· {item.context}</span>}
                {item.attention && (
                  <span className={`command-attention ${item.attention}`}>
                    {commandAttentionLabels[item.attention]}
                  </span>
                )}
                {item.dirty && (
                  <span className="dirty-dot" aria-label={translate('files:unsaved')}>
                    ●
                  </span>
                )}
              </button>
            </Tooltip>
            {onPin && (
              <Tooltip
                content={translate(item.pinned ? 'files:unpinTab' : 'files:pinTab', {
                  name: item.label,
                })}
              >
                <button
                  className="pane-tab-pin"
                  aria-pressed={item.pinned}
                  aria-label={translate(item.pinned ? 'files:unpinTab' : 'files:pinTab', {
                    name: item.label,
                  })}
                  onClick={() => onPin(item.id)}
                >
                  <Pin size={12} fill={item.pinned ? 'currentColor' : 'none'} />
                </button>
              </Tooltip>
            )}
            <Tooltip content={translate('files:close2', { value1: closeShortcut })}>
              <button
                className="pane-tab-close"
                aria-label={translate('files:close3', {
                  value1: item.terminal ? '' : translate('files:file'),
                  value2: item.label,
                })}
                disabled={item.closingDisabled}
                onClick={() => onClose(item.id)}
              >
                <Icon name="close" width="12" />
              </button>
            </Tooltip>
          </div>
        ))}
      <Tooltip content={translate('files:newTerminal', { value1: newShortcut })}>
        <button
          aria-label={
            numbered
              ? translate('files:newTerminalInNumberedPane', { number: pane + 1 })
              : translate('files:newTerminalInPane', { value1: paneName })
          }
          disabled={creating}
          onClick={onNew}
        >
          <Icon name="plus" width="15" />
        </button>
      </Tooltip>
      {shells && (
        <Dropdown>
          <DropdownTrigger>
            <button disabled={creating} aria-label={translate('connections:remoteShell')}>
              <ChevronDown size={13} />
            </button>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('connections:remoteShell')}
            items={shells}
            onAction={(key) => onShell?.(key === 'server' ? '' : String(key))}
          >
            {(item) => <DropdownItem key={item.id}>{item.label}</DropdownItem>}
          </DropdownMenu>
        </Dropdown>
      )}
      {onSplit &&
        splitDirections.map((direction) => {
          const label = translate(
            direction === 'columns' ? 'terminal:splitTerminalRight' : 'terminal:splitTerminalDown',
          );
          return (
            <Tooltip content={label} key={direction}>
              <button aria-label={label} disabled={creating} onClick={() => onSplit(direction)}>
                <Icon name={direction === 'rows' ? 'splitRows' : 'splitColumns'} width="14" />
              </button>
            </Tooltip>
          );
        })}
    </div>
  );
}
