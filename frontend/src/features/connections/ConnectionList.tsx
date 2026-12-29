import { t as translate } from '../../i18n/index.ts';
import { connectionStateLabel } from '../../i18n/connectionState';
import Tooltip from '../../components/Tooltip';
import { Columns3, Star } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  PopoverTrigger,
  PopoverContent,
} from '../../components/ui';
import { Dropdown, Popover } from '../../components/Popover';
import Icon from '../../components/Icon';
import { type CatalogSort } from './catalog';
import ConnectionLatency from './ConnectionLatency';
import PlatformIcon from './PlatformIcon';
import type { ConnectionCatalogViews } from './useConnectionCatalog';
import { catalogColumns } from './useCatalogColumns';

function WorkspaceStates({ states }: { states?: string[] }) {
  if (!states?.length) return <span aria-hidden="true">—</span>;
  const counts = new Map<string, number>();
  for (const state of states) counts.set(state, (counts.get(state) ?? 0) + 1);
  return (
    <>
      {Array.from(counts, ([state, count]) => (
        <span key={state} data-state={state}>
          {connectionStateLabel(state)}
          {states.length > 1 && ` ×${count}`}
        </span>
      ))}
    </>
  );
}

export default function ConnectionList({
  preferences,
  sessions,
  onOpen,
  onEdit,
  busy,
  systemRDP,
  demoLatency,
  attempt,
  demo,
  columns,
  shownColumns,
  columnStyle,
  updateColumns,
  sort,
  descending,
  setSelected,
  setSelection,
  setError,
  setDeleting,
  working,
  setDuplicating,
  setIncludeCredentials,
  list,
  compact,
  visible,
  latency,
  selectedSet,
  selectedIDs,
  focusedRow,
  pick,
  sortBy,
}: ConnectionCatalogViews['connectionList']) {
  const [menu, setMenu] = useState('');
  const [copiedAddress, setCopiedAddress] = useState('');
  const copyTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  function sortHeading(value: CatalogSort, label: string, className = '') {
    return (
      <button
        key={value}
        className={`catalog-column-sort ${className}`}
        aria-label={translate('connections:sortBy', {
          value1: label,
          value2:
            sort === value && !descending
              ? translate('connections:descending')
              : translate('connections:ascending'),
        })}
        aria-pressed={sort === value}
        onClick={() => sortBy(value)}
      >
        {label}
        {sort === value && (
          <Icon
            name="chevron"
            width="10"
            height="10"
            style={{ transform: descending ? 'rotate(-90deg)' : 'rotate(90deg)' }}
          />
        )}
      </button>
    );
  }
  return (
    <div
      className={`connection-list${compact ? ' connection-list-compact' : ''}`}
      aria-label={translate('connections:savedConnections')}
      role="region"
      tabIndex={0}
      style={columnStyle}
      ref={list}
    >
      <div className="connection-columns">
        <div className="connection-name-columns">
          <span />
          {shownColumns.map(({ id, label }) =>
            id === 'status' ? (
              <span key={id} className="connection-state-heading">
                {translate(label)}
              </span>
            ) : (
              sortHeading(
                id,
                translate(label),
                id === 'address'
                  ? 'connection-address-heading'
                  : id === 'username'
                    ? 'connection-user'
                    : id === 'name'
                      ? 'connection-name-heading'
                      : `connection-${id}`,
              )
            ),
          )}
        </div>
        <Tooltip
          content={
            demo
              ? translate('connections:demoSample')
              : translate('connections:refreshTCPConnectionTimesForTheCurrentList')
          }
        >
          <button
            className="latency-heading"
            aria-label={translate('connections:refreshTCPLatencyForTheCurrentList')}
            aria-disabled={demo}
            aria-busy={latency.refreshing || undefined}
            onClick={() => {
              if (!demo) latency.refresh();
            }}
          >
            <Icon
              name="refresh"
              width="12"
              height="12"
              className={latency.refreshing ? 'latency-refreshing' : undefined}
            />
            {translate('connections:tCPLatency')}
          </button>
        </Tooltip>
        <div className="catalog-row-actions">
          <Popover placement="bottom-end">
            <PopoverTrigger>
              <button className="icon-button" aria-label={translate('connections:columns')}>
                <Columns3 size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </PopoverTrigger>
            <PopoverContent
              className="catalog-column-settings"
              aria-label={translate('connections:columns')}
            >
              {catalogColumns.map(({ id, label, width }) => (
                <div className="catalog-column-setting" key={id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!columns[id]?.hidden}
                      disabled={id === 'name'}
                      onChange={(event) =>
                        updateColumns({
                          ...columns,
                          [id]: { ...columns[id], hidden: !event.target.checked },
                        })
                      }
                    />
                    {translate(label)}
                  </label>
                  <input
                    type="range"
                    min={width}
                    max={360}
                    disabled={columns[id]?.hidden}
                    aria-label={translate('connections:columnWidth', {
                      column: translate(label),
                    })}
                    value={columns[id]?.width ?? width}
                    onChange={(event) =>
                      updateColumns({
                        ...columns,
                        [id]: { ...columns[id], width: event.target.valueAsNumber },
                      })
                    }
                  />
                </div>
              ))}
              <button className="session-tool" onClick={() => updateColumns({})}>
                {translate('connections:resetColumns')}
              </button>
            </PopoverContent>
          </Popover>
        </div>
      </div>
      {visible.map((c, index) => (
        <div
          key={c.id}
          draggable={!working && !demo}
          onDragStart={(e) => {
            e.dataTransfer.setData(
              'application/x-termquay-connections',
              JSON.stringify(selectedSet.has(c.id) ? selectedIDs : [c.id]),
            );
            e.dataTransfer.effectAllowed = 'move';
          }}
          className={`connection-row ${selectedSet.has(c.id) ? 'selected' : ''}`}
          onContextMenu={(e) => {
            e.preventDefault();
            if (!selectedSet.has(c.id)) pick(c.id);
            if (!demo) setMenu(c.id);
          }}
        >
          <Tooltip
            content={`${c.name}\n${c.protocol.toUpperCase()} · ${c.username}@${c.host}:${c.port}`}
          >
            <div className="connection-name">
              <button
                className="connection-select"
                aria-label={c.name}
                aria-description={`${c.protocol.toUpperCase()} · ${c.username}@${c.host}:${c.port}`}
                aria-pressed={selectedSet.has(c.id)}
                tabIndex={index === Math.max(0, focusedRow) ? 0 : -1}
                onClick={(e) => pick(c.id, e.ctrlKey || e.metaKey, e.shiftKey)}
                onDoubleClick={() => !busy && (!demo || c.protocol === 'ssh') && onOpen(c)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
                    e.preventDefault();
                    setSelection(visible.map((c) => c.id));
                  }
                  if (e.key === ' ') {
                    e.preventDefault();
                    pick(c.id, true, e.shiftKey);
                  }
                  if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
                    e.preventDefault();
                    const next =
                      e.key === 'Home'
                        ? 0
                        : e.key === 'End'
                          ? visible.length - 1
                          : Math.max(
                              0,
                              Math.min(
                                visible.length - 1,
                                index + (e.key === 'ArrowDown' ? 1 : -1),
                              ),
                            );
                    pick(visible[next].id, false, e.shiftKey);
                    list.current
                      ?.querySelectorAll<HTMLElement>('.connection-select')
                      [next]?.focus();
                  }
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (!busy && (!demo || c.protocol === 'ssh')) onOpen(c);
                  }
                  if (demo) return;
                  if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                    e.preventDefault();
                    setSelected(c.id);
                    setMenu(c.id);
                  }
                  if (e.key === 'F2' && !busy) {
                    e.preventDefault();
                    onEdit(c);
                  }
                  if (e.key === 'Delete') {
                    e.preventDefault();
                    setError('');
                    setDeleting({ id: c.id, name: c.name });
                  }
                }}
              />
              <PlatformIcon connection={c} override={preferences[c.id]?.platform_icon} />
              <strong>
                {preferences[c.id]?.favorite && (
                  <Star
                    className="connection-favorite"
                    size={12}
                    fill="currentColor"
                    aria-label={translate('connections:favorite')}
                  />
                )}
                {c.name}
                {preferences[c.id]?.environment && (
                  <em className={`connection-environment ${preferences[c.id]?.environment}`}>
                    {
                      (
                        {
                          production: translate('connections:production'),
                          staging: translate('connections:staging'),
                          development: translate('connections:development'),
                        } as Record<string, string>
                      )[preferences[c.id]?.environment || '']
                    }
                  </em>
                )}
              </strong>
              {!columns.address?.hidden && (
                <span className="connection-address-text">
                  <span className="connection-host">
                    {(compact || columns.username?.hidden) && c.username && (
                      <span className="connection-address-user">{c.username}@</span>
                    )}
                    {compact && !columns.port?.hidden && c.host.includes(':')
                      ? `[${c.host}]`
                      : c.host}
                    {compact && !columns.port?.hidden && `:${c.port}`}
                  </span>
                  <Tooltip content={translate('connections:copyAddress')}>
                    <button
                      className="icon-button connection-copy-address"
                      aria-label={translate('connections:copyHostAddress', { host: c.host })}
                      onDoubleClick={(event) => event.stopPropagation()}
                      onClick={async (event) => {
                        event.stopPropagation();
                        try {
                          await navigator.clipboard.writeText(c.host);
                          setCopiedAddress(c.id);
                          clearTimeout(copyTimer.current);
                          copyTimer.current = setTimeout(() => setCopiedAddress(''), 1500);
                        } catch (error) {
                          setError(error);
                        }
                      }}
                    >
                      <Icon name={copiedAddress === c.id ? 'check' : 'copy'} width="13" />
                    </button>
                  </Tooltip>
                </span>
              )}
              {!columns.port?.hidden && <span className="connection-port">{c.port}</span>}
              {!columns.username?.hidden && <span className="connection-user">{c.username}</span>}
              {!columns.protocol?.hidden && (
                <small className="connection-protocol">{c.protocol.toUpperCase()}</small>
              )}
              {!columns.status?.hidden && (
                <small className="connection-session-state">
                  <WorkspaceStates states={sessions[c.id]} />
                </small>
              )}
            </div>
          </Tooltip>
          <ConnectionLatency
            name={c.name}
            demo={demo}
            measurement={(demoLatency || latency.measurements)[c.id]}
            onRefresh={() => latency.refresh(c.id)}
          />
          <div className="catalog-row-actions">
            <button
              className="session-tool catalog-connect"
              aria-label={translate(
                sessions[c.id]?.length ? 'connections:switchByName' : 'connections:connectByName',
                { name: c.name },
              )}
              disabled={busy || (demo && c.protocol !== 'ssh')}
              onClick={() => onOpen(c)}
            >
              {sessions[c.id]?.length
                ? translate('connections:switchToWorkspace')
                : translate('connections:connect')}
            </button>
            <Dropdown isOpen={menu === c.id} onOpenChange={(open) => setMenu(open ? c.id : '')}>
              <DropdownTrigger>
                <button
                  className="icon-button row-menu"
                  disabled={demo}
                  aria-label={translate('connections:connectionActions', { value1: c.name })}
                  onFocus={() => setSelected(c.id)}
                >
                  <Icon name="more" />
                </button>
              </DropdownTrigger>
              <DropdownMenu
                aria-label={translate('connections:connectionActions', { value1: c.name })}
                disabledKeys={busy ? ['open', 'another', 'edit', 'duplicate'] : []}
                onAction={(key) => {
                  if (demo) return;
                  if (key === 'open') onOpen(c);
                  if (key === 'another') onOpen(c, true);
                  if (key === 'system') onOpen(c, true, 'system');
                  if (key === 'edit') onEdit(c);
                  if (key === 'duplicate') {
                    setError('');
                    setIncludeCredentials(false);
                    setDuplicating(c);
                  }
                  if (key === 'delete') {
                    setError('');
                    setDeleting({ id: c.id, name: c.name });
                  }
                }}
              >
                <DropdownItem key="open">
                  {translate('connections:connectLocateWorkspace')}
                </DropdownItem>
                <DropdownItem key="another">
                  {translate('connections:openAnotherWorkspace')}
                </DropdownItem>
                <DropdownItem
                  key="system"
                  className={c.protocol === 'rdp' ? '' : 'hidden'}
                  isDisabled={busy || !systemRDP || c.protocol !== 'rdp'}
                >
                  {translate('connections:useSystemClient')}
                </DropdownItem>
                <DropdownItem key="edit">{translate('connections:editConnection')}</DropdownItem>
                <DropdownItem key="duplicate">
                  {translate('connections:copyConfiguration')}
                </DropdownItem>
                <DropdownItem key="delete" color="danger">
                  {translate('connections:deleteConnection')}
                </DropdownItem>
              </DropdownMenu>
            </Dropdown>
          </div>
          {attempt?.connectionID === c.id && (
            <div className="catalog-attempt">{attempt.content}</div>
          )}
        </div>
      ))}
    </div>
  );
}
