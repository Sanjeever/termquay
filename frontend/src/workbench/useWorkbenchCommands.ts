import type useWorkbenchState from './useWorkbenchState';
import type useLocalShells from './useLocalShells';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import type useWorkspaceCommands from './useWorkspaceCommands';
import {
  commandTasksTabID,
  agentTabID,
  logsTabID,
  dockerTabID,
  filesTabID,
} from './workspaceModules';

import { t as translate } from '../i18n/index.ts';
import { message as uiMessage } from '../i18n/messages.ts';
import { useEffect, useRef } from 'react';
import { Events, System } from '@wailsio/runtime';
import { type WorkbenchCommand } from '../components/CommandPalette';
import { shortcutLabel } from '../lib/shortcuts';
import { uiZoomLevels } from '../features/settings/appearance';

export default function useWorkbenchCommands(
  state: ReturnType<typeof useWorkbenchState>,
  shells: ReturnType<typeof useLocalShells>,
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>,
  workspaceCommands: ReturnType<typeof useWorkspaceCommands>,
  tools: WorkbenchCommand[],
) {
  const {
    appearance,
    updateAppearance,
    demoScene,
    workspaces,
    active,
    appLock,
    setPreferenceError,
    dialog,
    rdpStart,
    settings,
    palette,
    setPalette,
    setPaletteScope,
    setPaletteQuery,
    paletteDraftTarget,
    snippets,
    snippetInsert,
    setSnippetInsert,
    filesTab,
    commandTasksTab,
    agentTab,
    agentOpen,
    logsTab,
    logsOpen,
    commandTasksOpen,
    dockerTab,
    shortcuts,
    current,
    workspaceRestore,
    restoreDialog,
    setRestoreDialog,
    workspaceSetLayout,
    select,
  } = state;
  const { localShells, closeCurrentTab, newTerminal, newLocalTerminal } = shells;
  const { closing, quitConfirm, restarting, closeWorkspace, attempt } = lifecycle;
  const commands: WorkbenchCommand[] = [
    ...workspaceCommands.commands,
    ...tools,
    {
      id: 'palette',
      label: translate('common:commandSearch2'),
      shortcut: shortcutLabel(shortcuts.palette),
      kind: 'command',
      run: () => {
        setPaletteScope('all');
        setPaletteQuery('');
        setPalette(true);
      },
    },
    ...(current?.ssh || localShells.length
      ? [
          {
            id: 'newTerminal',
            label: translate('common:newTerminal'),
            priority: current?.ssh ? 2 : 0,
            shortcut: shortcutLabel(shortcuts.newTerminal),
            kind: 'command' as const,
            run: newTerminal,
          },
        ]
      : []),
    ...(localShells.length
      ? [
          {
            id: 'newLocalTerminal',
            label: translate('common:newLocalTerminal'),
            shortcut: shortcutLabel(shortcuts.newLocalTerminal),
            kind: 'command' as const,
            run: newLocalTerminal,
          },
        ]
      : []),
    {
      id: 'workspaceSearch',
      label: translate('common:openWorkspaces'),
      shortcut: shortcutLabel(shortcuts.workspaceSearch),
      kind: 'command',
      run: () => {
        setPaletteScope('workspace');
        setPaletteQuery('');
        setPalette(true);
      },
    },
    ...(current || settings || commandTasksOpen || logsOpen || agentOpen
      ? [
          {
            id: 'closeTab',
            label: translate('common:closeCurrentTab'),
            shortcut: shortcutLabel(shortcuts.closeTab),
            kind: 'command' as const,
            run: closeCurrentTab,
          },
        ]
      : []),
    ...(current
      ? [
          {
            id: 'closeWorkspace',
            label: translate('common:closeWorkspace'),
            shortcut: shortcutLabel(shortcuts.closeWorkspace),
            kind: 'command' as const,
            run: () => closeWorkspace(),
          },
        ]
      : []),
    ...(['nextWorkspace', 'previousWorkspace'] as const)
      .filter(
        () =>
          workspaces.length > 0 || agentTab || commandTasksTab || logsTab || dockerTab || filesTab,
      )
      .map((id) => ({
        id,
        label:
          id === 'nextWorkspace'
            ? translate('common:nextWorkspace')
            : translate('common:previousWorkspace'),
        shortcut: shortcutLabel(shortcuts[id]),
        kind: 'command' as const,
        run: () => {
          const ids = [
            '',
            ...workspaces.map((workspace) => workspace.id),
            ...(commandTasksTab ? [commandTasksTabID] : []),
            ...(agentTab ? [agentTabID] : []),
            ...(logsTab ? [logsTabID] : []),
            ...(dockerTab ? [dockerTabID] : []),
            ...(filesTab ? [filesTabID] : []),
          ];
          select(
            ids[
              (ids.indexOf(active) + (id === 'nextWorkspace' ? 1 : -1) + ids.length) % ids.length
            ],
          );
        },
      })),
    ...(['uiZoomIn', 'uiZoomOut', 'uiZoomReset'] as const)
      .filter((id) =>
        id === 'uiZoomIn'
          ? appearance.uiZoom < uiZoomLevels[uiZoomLevels.length - 1]
          : id === 'uiZoomOut'
            ? appearance.uiZoom > 1
            : appearance.uiZoom !== 1,
      )
      .map((id) => ({
        id,
        label:
          id === 'uiZoomIn'
            ? translate('common:zoomInInterface')
            : id === 'uiZoomOut'
              ? translate('common:zoomOutInterface')
              : translate('common:actualInterfaceSize'),
        kind: 'command' as const,
        run: () =>
          updateAppearance({
            ...appearance,
            uiZoom:
              id === 'uiZoomReset'
                ? 1
                : uiZoomLevels[
                    uiZoomLevels.indexOf(appearance.uiZoom) + (id === 'uiZoomIn' ? 1 : -1)
                  ],
          }),
      })),
    ...(workspaceRestore.startup?.entries?.length
      ? [
          {
            id: 'restore-layout',
            label: translate('common:restorePreviousLayout'),
            kind: 'command' as const,
            run: () => setRestoreDialog(workspaceRestore.startup),
          },
        ]
      : []),
    ...(current?.ssh?.current?.insertionTarget() || current?.local
      ? snippets.map((snippet) => ({
          id: `snippet-${snippet.id}`,
          label: translate('common:insertSnippet', { value1: snippet.name }),
          detail: snippet.group,
          kind: 'command' as const,
          run: () => {
            const target = current?.local ? current.id : current?.ssh?.current?.insertionTarget();
            if (target && current)
              setSnippetInsert({
                snippet,
                workspace: current.id,
                terminal:
                  paletteDraftTarget?.workspace === current.id
                    ? paletteDraftTarget.terminal
                    : target,
                draft: paletteDraftTarget?.workspace === current.id,
              });
          },
        }))
      : []),
  ];
  const menuCommand = useRef<(id: string) => void>(() => {});
  menuCommand.current = (id) => {
    if (
      appLock.locked.current ||
      demoScene ||
      dialog ||
      rdpStart ||
      restoreDialog ||
      snippetInsert ||
      attempt.trust ||
      closing ||
      quitConfirm ||
      restarting ||
      document.querySelector('[role=dialog]')
    )
      return;
    commands.find((command) => command.id === id)?.run();
  };
  useEffect(
    () => Events.On('app:menu-command', (event) => menuCommand.current(event.data as string)),
    [],
  );
  const menuState = JSON.stringify(
    appLock.status?.locked ||
      dialog ||
      rdpStart ||
      restoreDialog ||
      workspaceSetLayout ||
      snippetInsert ||
      attempt.trust ||
      closing ||
      quitConfirm ||
      restarting ||
      palette
      ? {}
      : Object.fromEntries(
          commands.map((command) => [
            command.id,
            command.shortcut === translate('common:unassigned') ? '' : command.shortcut || '',
          ]),
        ),
  );
  useEffect(() => {
    if (!demoScene && System.IsMac())
      void Events.Emit('app:menu-state', JSON.parse(menuState) as Record<string, string>).catch(
        (error) => setPreferenceError(uiMessage('common:couldNotUpdateMenu', { value1: error })),
      );
  }, [menuState, demoScene, setPreferenceError]);
  return { commands };
}
