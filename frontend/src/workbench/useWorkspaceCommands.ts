import type useWorkbenchState from './useWorkbenchState';
import type useWorkspaceConnections from './useWorkspaceConnections';

import { connectionStateLabel } from '../i18n/connectionState';
import { t as translate } from '../i18n/index.ts';
import { useMemo } from 'react';
import { type WorkbenchCommand } from '../components/CommandPalette';

export default function useWorkspaceCommands(
  state: ReturnType<typeof useWorkbenchState>,
  connections: ReturnType<typeof useWorkspaceConnections>,
) {
  const {
    workspaces,
    active,
    catalog,
    preferences,
    palette,
    recentWorkspaces,
    localLabels,
    select,
  } = state;
  const { openSaved } = connections;
  const workspacePriority = (id: string) => {
    if (id === active) return recentWorkspaces.current.length + 1;
    const index = recentWorkspaces.current.indexOf(id);
    return index < 0 ? 0 : recentWorkspaces.current.length - index;
  };
  const paletteConnections = useMemo(() => {
    if (!palette || !catalog) return [];
    return catalog.connections
      .map((connection) => {
        const preference = preferences[connection.id];
        return {
          connection,
          favorite: !!preference?.favorite,
          lastConnected: Date.parse(preference?.last_connected || '') || 0,
        };
      })
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.lastConnected - a.lastConnected);
  }, [catalog, palette, preferences]);
  const paletteGroups = useMemo(
    () => new Map(catalog?.groups.map((group) => [group.id, group.name])),
    [catalog?.groups],
  );
  const openConnections = new Set(workspaces.map((workspace) => workspace.connectionID));
  const commands: WorkbenchCommand[] = [
    ...workspaces.map((w) => {
      const c = w.rdp?.connection || w.connection;
      const environment = preferences[w.connectionID]?.environment;
      const environmentName = environment
        ? (
            {
              production: translate('common:production'),
              staging: translate('common:staging'),
              development: translate('common:development'),
            } as Record<string, string>
          )[environment]
        : '';
      return {
        id: `workspace-${w.id}`,
        label: localLabels.get(w.id) || w.name,
        alternateName: c?.name,
        detail: [
          w.local
            ? `${w.local.shell} · ${w.local.directory}`
            : c
              ? `${c.protocol.toUpperCase()} · ${c.username}@${c.host}:${c.port}`
              : '',
          environmentName,
          connectionStateLabel(w.state || 'not-connected'),
        ]
          .filter(Boolean)
          .join(' · '),
        search: c ? paletteGroups.get(c.group_id) : undefined,
        kind: 'workspace' as const,
        priority: workspacePriority(w.id),
        run: () => select(w.id),
      };
    }),
    ...paletteConnections.map(({ connection: c }) => {
      const another = openConnections.has(c.id);
      return {
        id: `connection-${c.id}`,
        label: another ? translate('common:openAnotherWorkspaceFor', { name: c.name }) : c.name,
        detail: `${c.protocol.toUpperCase()} · ${c.username}@${c.host}:${c.port}`,
        search: `${c.name} ${paletteGroups.get(c.group_id) || ''}`,
        queryOnly: another,
        kind: 'connection' as const,
        run: () => openSaved(c, another),
      };
    }),
  ];
  return { commands };
}
