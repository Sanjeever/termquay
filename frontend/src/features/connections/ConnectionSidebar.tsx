import { useEffect, useRef, useState } from 'react';
import { ListCollapse, PanelLeftClose, Settings2, Star } from 'lucide-react';
import Tooltip from '../../components/Tooltip';
import { t } from '../../i18n';
import { connectionStateLabel } from '../../i18n/connectionState';
import type useConnectionCatalog from './useConnectionCatalog';
import ConnectionLatency from './ConnectionLatency';
import PlatformIcon from './PlatformIcon';
import SelectControl from '../../components/SelectControl';
import ErrorNotice from '../../components/ErrorNotice';
import ResizeHandle from '../../components/layout/ResizeHandle';
import { ExplorerWorkspaces } from '../../components/layout/WorkbenchSlots';

export type SidebarOptions = {
  /** The active SSH dock owns sizing when the sidebar is embedded. */
  host?: HTMLDivElement | null;
  /** Saved connection of the foreground workspace. */
  current: string;
  /** Preferred width before a narrow window overlays the panel. */
  width: number;
  onWidth(value: number): void;
  onManage(): void;
  onClose(): void;
};

export default function ConnectionSidebar({
  catalog,
  options,
}: {
  catalog: ReturnType<typeof useConnectionCatalog>;
  options: SidebarOptions;
}) {
  const {
    visible,
    scopeName,
    connectionGroups,
    catalogToolbar,
    connectionList,
    filtered,
    clearFilters,
    latency,
    error,
    setError,
  } = catalog;
  const { group, view, scope, groups, scopes } = connectionGroups;
  const groupNames = new Map(groups.map((item) => [item.id, item.name]));
  const { preferences, sessions, onOpen, busy, pick, selectedSet, attempt } = connectionList;
  const { search, setSearch, protocol, setProtocol } = catalogToolbar;
  const input = useRef<HTMLInputElement>(null);
  const densityKey = 'termquay.sidebar.compact';
  const [compact, setCompact] = useState(() => localStorage.getItem(densityKey) === 'true');
  useEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);
  return (
    <aside
      className="connection-sidebar"
      aria-label={t('connections:connectionList')}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.defaultPrevented) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          options.onClose();
          return;
        }
        if (
          !['ArrowDown', 'ArrowUp'].includes(e.key) ||
          !(
            e.target === input.current ||
            (e.target as HTMLElement).closest('.connection-sidebar__target')
          )
        )
          return;
        const rows = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>(
            '.connection-sidebar__target:not(:disabled)',
          ),
        );
        if (!rows.length) return;
        const i = rows.indexOf(e.target as HTMLButtonElement);
        e.preventDefault();
        rows[
          i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
        ].focus();
      }}
    >
      <div className="connection-sidebar__body">
        {!options.host && <ExplorerWorkspaces />}
        <header>
          <button className="session-tool" onClick={options.onManage}>
            <Settings2 size={14} />
            {t('common:connectionCenter')}
          </button>
          <Tooltip content={t('connections:compactRows')}>
            <button
              className="icon-button"
              aria-label={t('connections:compactRows')}
              aria-pressed={compact}
              onClick={() => {
                if (!connectionList.demo) localStorage.setItem(densityKey, String(!compact));
                setCompact(!compact);
              }}
            >
              <ListCollapse size={15} />
            </button>
          </Tooltip>
          <button className="icon-button" aria-label={t('common:close')} onClick={options.onClose}>
            <PanelLeftClose size={15} />
          </button>
        </header>
        <input
          ref={input}
          type="search"
          value={search}
          aria-label={t('connections:searchConnections')}
          placeholder={t('connections:searchConnections')}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="connection-sidebar__filters">
          <SelectControl
            aria-label={t('connections:groups')}
            value={group ? 'group:' + group : view}
            onChange={(e) => {
              const value = e.target.value;
              if (value.startsWith('group:')) scope('all', value.slice(6));
              else scope(value);
            }}
          >
            {scopes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label} ({item.count})
              </option>
            ))}
            <option value="group:ungrouped">{t('connections:ungrouped')}</option>
            {groups.map((item) => (
              <option key={item.id} value={'group:' + item.id}>
                {item.name}
              </option>
            ))}
          </SelectControl>
          <SelectControl
            aria-label={t('connections:protocolFilter')}
            value={protocol}
            onChange={(e) => setProtocol(e.target.value)}
          >
            <option value="all">{t('connections:all')}</option>
            <option value="ssh">SSH</option>
            <option value="rdp">RDP</option>
          </SelectControl>
        </div>
        {filtered && (
          <button className="session-tool" onClick={clearFilters}>
            {t('connections:clearFilters')}
          </button>
        )}
        <ErrorNotice message={error} onDismiss={() => setError('')} />
        <ErrorNotice message={latency.error} />
        <div className="connection-sidebar__list" data-compact={compact} aria-label={scopeName}>
          {visible.map((c) => {
            const environment = preferences[c.id]?.environment;
            const address = `${c.protocol.toUpperCase()} · ${c.username ? c.username + '@' : ''}${c.host}:${c.port}`;
            const label =
              environment === 'production'
                ? t('common:production')
                : environment === 'staging'
                  ? t('common:staging')
                  : environment === 'development'
                    ? t('common:development')
                    : '';
            const status = sessions[c.id]?.map(connectionStateLabel).join(' · ');
            const details = [c.name, address, groupNames.get(c.group_id), label, status]
              .filter(Boolean)
              .join('\n');
            return (
              <div
                className="connection-sidebar__row"
                key={c.id}
                data-selected={selectedSet.has(c.id)}
                data-current={c.id === options.current}
              >
                <Tooltip placement="right" content={details} passEscape>
                  <button
                    className="connection-sidebar__target"
                    aria-description={compact ? details : undefined}
                    aria-current={c.id === options.current ? 'page' : undefined}
                    disabled={busy}
                    onClick={() => {
                      pick(c.id);
                      onOpen(c);
                    }}
                  >
                    <strong>
                      <PlatformIcon connection={c} override={preferences[c.id]?.platform_icon} />
                      {preferences[c.id]?.favorite && <Star size={12} fill="currentColor" />}
                      {c.name}
                    </strong>
                    <small>{address}</small>
                    {compact && environment === 'production' && (
                      <span className="connection-environment production">{label}</span>
                    )}
                    {(label || status) && (
                      <small className="connection-sidebar__status">
                        {label} {status}
                      </small>
                    )}
                  </button>
                </Tooltip>
                <ConnectionLatency
                  name={c.name}
                  demo={connectionList.demo}
                  measurement={(connectionList.demoLatency || latency.measurements)[c.id]}
                  onRefresh={() => latency.refresh(c.id)}
                />
                {attempt?.connectionID === c.id && attempt.content}
              </div>
            );
          })}
          {!visible.length && (
            <p className="sidebar-empty">{t('connections:noMatchingConnections')}</p>
          )}
        </div>
      </div>
      {!options.host && (
        <ResizeHandle
          label={t('connections:sidebarWidth')}
          value={options.width}
          min={220}
          max={440}
          onChange={options.onWidth}
        />
      )}
    </aside>
  );
}
