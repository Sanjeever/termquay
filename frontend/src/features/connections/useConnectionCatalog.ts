import { t as translate, currentLocale } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { Clock3, PanelsTopLeft, Server, Star } from 'lucide-react';
import {
  useDeferredValue,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  MoveConnectionsToGroup,
  MoveGroup,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  Connection,
  ConnectionPreference,
  Group,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import { catalogConnections, catalogScopes, type CatalogSort } from './catalog';
import { selectItems } from '../../lib/selection';
import useConnectionLatency from './useConnectionLatency';
import type { SidebarOptions } from './ConnectionSidebar';
import useCatalogColumns from './useCatalogColumns';

export type ConnectionCenterProps = {
  groupsVisible?: boolean;
  sidebar?: SidebarOptions;
  latencyHost?: HTMLSpanElement | null;
  currentID?: string;
  connections: Connection[];
  groups: Group[];
  onOpen(c: Connection, another?: boolean, client?: string): void;
  onEdit(c: Connection): void;
  onNew(temporary: boolean): void;
  onReload(): void;
  busy: boolean;
  preferences: Record<string, ConnectionPreference | undefined>;
  sessions: Record<string, string[]>;
  loading: boolean;
  loadError: string;
  systemRDP: boolean;
  localTerminalAction?: ReactNode;
  active: boolean;
  demoLatency?: ReturnType<typeof useConnectionLatency>['measurements'];
  attempt?: { connectionID: string; content: ReactNode };
};
export default function useConnectionCatalog({
  sidebar,
  currentID,
  connections,
  groups,
  preferences,
  sessions,
  onOpen,
  onEdit,
  onNew,
  onReload,
  busy,
  loading,
  loadError,
  systemRDP,
  localTerminalAction,
  active,
  demoLatency,
  attempt,
}: ConnectionCenterProps) {
  useTranslation();
  const demo = demoLatency !== undefined;
  const { columns, shownColumns, columnStyle, updateColumns } = useCatalogColumns({ demo });
  const [search, setSearch] = useState('');
  const [protocol, setProtocol] = useState('all');
  const [environment, setEnvironment] = useState('');
  const [tag, setTag] = useState('');
  const [view, setView] = useState('all');
  const [group, setGroup] = useState('');
  const [sort, setSort] = useState<CatalogSort>('name');
  const [descending, setDescending] = useState(false);
  const [selected, setSelected] = useState('');
  const [selection, setSelection] = useState<string[]>([]);
  const anchor = useRef('');
  const [moveOpen, setMoveOpen] = useState(false);
  const [credentialTargets, setCredentialTargets] = useState<Connection[]>();
  const [dropTarget, setDropTarget] = useState('');
  const [error, setError] = useMessageState('');
  const [groupDialog, setGroupDialog] = useState<{ value?: Group }>();
  const [deleting, setDeleting] = useState<{ id: string; name: string; group?: boolean }>();
  const [working, setWorking] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [duplicating, setDuplicating] = useState<Connection>();
  const [includeCredentials, setIncludeCredentials] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const inSidebar = !!sidebar;
  useLayoutEffect(() => {
    if (inSidebar) return;
    const element = list.current;
    if (!element) return;
    const measure = () => {
      if (element.clientWidth) setCompact(element.clientWidth < 900);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [inSidebar]);
  const query = useDeferredValue(search);
  const { favorites, recent, opened } = useMemo(
    () => catalogScopes(connections, preferences, sessions),
    [connections, preferences, sessions],
  );
  const scopes = [
    {
      id: 'all',
      label: translate('connections:allConnections'),
      icon: Server,
      count: connections.length,
    },
    {
      id: 'favorite',
      label: translate('connections:favorites'),
      icon: Star,
      count: favorites,
    },
    {
      id: 'recent',
      label: translate('connections:recentConnections'),
      icon: Clock3,
      count: recent,
    },
    {
      id: 'opened',
      label: translate('connections:opened'),
      icon: PanelsTopLeft,
      count: opened.length,
    },
  ];
  const candidates = view === 'opened' ? opened : connections;
  const filtered = !!(search || environment || tag || protocol !== 'all');
  function clearFilters() {
    setSearch('');
    setEnvironment('');
    setTag('');
    setProtocol('all');
  }
  /* oxlint-disable react/exhaustive-deps -- Locale invalidates catalog ordering performed by the shared locale-aware helper. */
  const visible = useMemo(
    () =>
      catalogConnections(candidates, groups, preferences, {
        view: view === 'opened' ? 'all' : view,
        group,
        protocol,
        search: query,
        sort,
        descending,
        environment,
        tags: tag.split(',').filter(Boolean),
      }),
    [
      candidates,
      groups,
      preferences,
      view,
      group,
      protocol,
      query,
      sort,
      descending,
      environment,
      tag,
      currentLocale(),
    ],
  );
  /* oxlint-enable react/exhaustive-deps */
  const targets = useMemo(
    () => (active ? visible : connections.filter((c) => c.id === currentID)),
    [active, connections, currentID, visible],
  );
  const latency = useConnectionLatency(
    connections,
    (active ? !!sidebar || !compact : !!currentID) && !demo && !loading && !loadError,
    demo ? [] : targets,
  );
  const selectedSet = new Set(selection);
  const selectedIDs = visible.filter((c) => selectedSet.has(c.id)).map((c) => c.id);
  const focusedRow = visible.findIndex((connection) => connection.id === selected);
  const selectedConnection =
    selectedIDs.length === 1 ? visible.find((c) => c.id === selectedIDs[0]) : undefined;
  function pick(id: string, toggle = false, range = false) {
    setSelection((prev) =>
      selectItems(
        visible.map((c) => c.id),
        prev,
        id,
        anchor.current,
        toggle,
        range,
      ),
    );
    setSelected(id);
    if (!range) anchor.current = id;
  }
  const scopeName = group
    ? group === 'ungrouped'
      ? translate('connections:ungrouped')
      : groups.find((g) => g.id === group)?.name || translate('connections:groups')
    : scopes.find((item) => item.id === view)?.label;
  function scope(nextView: string, nextGroup = '') {
    setView(nextView);
    setGroup(nextGroup);
    setSelected('');
    setSelection([]);
    if (nextView === 'recent') {
      setSort('recent');
      setDescending(false);
    }
  }
  function sortBy(next: CatalogSort) {
    setSort(next);
    setDescending(next === sort ? !descending : false);
  }
  async function move(ids: string[], target: string) {
    if (working || demo) return;
    setWorking(true);
    setError('');
    try {
      await MoveConnectionsToGroup(ids, target);
      setMoveOpen(false);
      setSelection([]);
      onReload();
    } catch (e) {
      setError(e);
    } finally {
      setWorking(false);
    }
  }
  async function moveGroup(id: string, parent: string, before = '') {
    if (working || demo) return;
    setWorking(true);
    setError('');
    try {
      await MoveGroup(id, parent, before);
      onReload();
    } catch (e) {
      setError(e);
    } finally {
      setWorking(false);
    }
  }
  function dragOver(e: React.DragEvent, target: string) {
    if (demo) return;
    if (
      e.dataTransfer.types.some((t) =>
        ['application/x-termquay-connections', 'application/x-termquay-group'].includes(t),
      )
    ) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      setDropTarget(target);
    }
  }
  function drop(e: React.DragEvent, target: string) {
    e.preventDefault();
    e.stopPropagation();
    if (demo) return;
    setDropTarget('');
    const source = e.dataTransfer.getData('application/x-termquay-group');
    if (source) {
      const g = groups.find((g) => g.id === target);
      void moveGroup(source, e.shiftKey && g ? g.parent_id : target, e.shiftKey && g ? g.id : '');
      return;
    }
    try {
      const ids = JSON.parse(e.dataTransfer.getData('application/x-termquay-connections'));
      if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string'))
        throw uiMessage('connections:invalidDraggedConnectionData');
      void move(ids, target);
    } catch (error) {
      setError(error);
    }
  }

  return {
    dragOver,
    drop,
    loading,
    scopeName,
    latency,
    groupDialog,
    deleting,
    duplicating,
    moveOpen,
    error,
    setError,
    attempt,
    visible,
    loadError,
    onReload,
    filtered,
    group,
    view,
    clearFilters,
    connectionGroups: {
      groups,
      demo,
      view,
      group,
      dropTarget,
      setDropTarget,
      setError,
      setGroupDialog,
      setDeleting,
      working,
      scopes,
      scope,
      moveGroup,
      dragOver,
      drop,
    },
    catalogToolbar: {
      preferences,
      onNew,
      busy,
      loading,
      loadError,
      localTerminalAction,
      demo,
      search,
      setSearch,
      protocol,
      setProtocol,
      environment,
      setEnvironment,
      tag,
      setTag,
      view,
      group,
      error,
      setError,
      setImportOpen,
      clearFilters,
      scope,
    },
    connectionList: {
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
    },
    catalogActions: {
      connections,
      preferences,
      onEdit,
      onReload,
      busy,
      loading,
      demo,
      shownColumns,
      view,
      sort,
      setSort,
      descending,
      setDescending,
      setSelection,
      setMoveOpen,
      setCredentialTargets,
      setError,
      working,
      visible,
      selectedSet,
      selectedIDs,
      selectedConnection,
      sortBy,
    },
    catalogDialogs: {
      groups,
      onReload,
      group,
      setGroup,
      setSelected,
      moveOpen,
      setMoveOpen,
      credentialTargets,
      setCredentialTargets,
      error,
      setError,
      groupDialog,
      setGroupDialog,
      deleting,
      setDeleting,
      working,
      setWorking,
      importOpen,
      setImportOpen,
      duplicating,
      setDuplicating,
      includeCredentials,
      setIncludeCredentials,
      selectedIDs,
      move,
    },
  };
}
export type ConnectionCatalogViews = ReturnType<typeof useConnectionCatalog>;
