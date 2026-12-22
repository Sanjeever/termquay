import type useWorkbenchState from './useWorkbenchState';
import type useWorkspaceLifecycle from './useWorkspaceLifecycle';
import { loadLocalTerminalWorkspace } from './workspaceModules';

import { message as uiMessage } from '../i18n/messages.ts';
import { createRef, useEffect, useState } from 'react';
import {
  ListLocalShells,
  OpenLocalTerminal,
  CloseLocalTerminal,
  ChooseLocalTerminalDirectory,
  GetLocalTerminalDirectories,
  GetLocalTerminalDirectory,
} from '../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { LocalShell } from '../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import LocalTerminalLauncher from '../features/terminal/LocalTerminalLauncher';
import type {
  LocalTerminalSession,
  LocalTerminalWorkspaceHandle,
} from '../features/terminal/LocalTerminalWorkspace';
import { localDirectoryName, localDirectoryReport } from '../features/terminal/localTerminal';

export default function useLocalShells(
  state: ReturnType<typeof useWorkbenchState>,
  lifecycle: ReturnType<typeof useWorkspaceLifecycle>,
) {
  const {
    workspaces,
    setWorkspaces,
    catalog,
    setPreferenceError,
    settings,
    setSettings,
    localOpening,
    current,
    focusedWorkspace,
    latestWorkspaces,
    select,
    locked,
  } = state;
  const { closeWorkspace, attempt } = lifecycle;
  const [localShells, setLocalShells] = useState<LocalShell[]>([]);
  const [localDirectories, setLocalDirectories] = useState<string[]>([]);
  const [openingLocal, setOpeningLocal] = useState(false);
  useEffect(() => {
    ListLocalShells()
      .then((values) => setLocalShells(values || []))
      .catch((e) => setPreferenceError(e));
  }, [setPreferenceError]);
  useEffect(() => {
    if (!catalog) return;
    GetLocalTerminalDirectories()
      .then((paths) => setLocalDirectories(paths || []))
      .catch(setPreferenceError);
  }, [catalog, setPreferenceError]);
  async function openLocalShell(kind: string, directory?: string) {
    if (localOpening.current || latestWorkspaces.current.length >= 16) return;
    localOpening.current = true;
    setOpeningLocal(true);
    try {
      const previousWorkspace = focusedWorkspace.current;
      const previous = previousWorkspace?.local;
      let path =
        directory ??
        (previous?.kind === kind && previous.directory !== '~' ? previous.directory : '');
      if (
        directory === undefined &&
        previous?.kind === kind &&
        kind !== 'wsl' &&
        previousWorkspace?.sessionID &&
        !previous.terminal.current
          ?.sessions()
          .find((session) => session.id === previousWorkspace.sessionID)?.ended
      ) {
        const resolved = await GetLocalTerminalDirectory(previousWorkspace.sessionID);
        if (resolved) {
          path = resolved;
          localDirectoryChanged(previousWorkspace.id, resolved, previous.hostname);
        }
      }
      await loadLocalTerminalWorkspace();
      const terminal = await OpenLocalTerminal(kind, path, 100, 30);
      if (latestWorkspaces.current.length >= 16) {
        await CloseLocalTerminal(terminal.id);
        throw uiMessage('common:openWorkspaceLimitReached16');
      }
      const workspaceID = crypto.randomUUID();
      setWorkspaces((previous) => [
        ...previous,
        {
          id: workspaceID,
          sessionID: terminal.id,
          connectionID: '',
          name: localDirectoryName(terminal.directory),
          state: 'running',
          local: {
            shell: terminal.name,
            kind,
            directory: terminal.directory,
            hostname: terminal.hostname,
            terminal: createRef<LocalTerminalWorkspaceHandle>(),
          },
        },
      ]);
      select(workspaceID);
      GetLocalTerminalDirectories()
        .then((paths) => setLocalDirectories(paths || []))
        .catch(setPreferenceError);
    } catch (e) {
      setPreferenceError(e);
    } finally {
      localOpening.current = false;
      setOpeningLocal(false);
    }
  }
  async function chooseLocalDirectory(kind: string) {
    if (localOpening.current) return;
    localOpening.current = true;
    setOpeningLocal(true);
    let directory = '';
    try {
      directory = await ChooseLocalTerminalDirectory();
    } catch (error) {
      setPreferenceError(error);
    } finally {
      localOpening.current = false;
      setOpeningLocal(false);
    }
    if (directory && !locked.current) void openLocalShell(kind, directory);
  }
  function localLauncher(compact = false) {
    return (
      <LocalTerminalLauncher
        compact={compact}
        shells={localShells}
        shell={current?.local?.kind}
        directory={current?.local?.directory}
        recent={localDirectories}
        disabled={openingLocal || attempt.busy || !catalog || workspaces.length >= 16}
        onOpen={(kind, directory) => {
          void openLocalShell(kind, directory);
        }}
        onChooseDirectory={(kind) => {
          void chooseLocalDirectory(kind);
        }}
      />
    );
  }
  function localDirectoryChanged(id: string, path: string, host: string) {
    setWorkspaces((previous) => {
      let changed = false;
      const next = previous.map((workspace) => {
        if (workspace.id !== id || !workspace.local) return workspace;
        const directory = localDirectoryReport(
          path,
          host,
          workspace.local.hostname,
          workspace.local.kind,
        );
        if (!directory || directory === workspace.local.directory) return workspace;
        changed = true;
        return {
          ...workspace,
          name: workspace.local.renamed ? workspace.name : localDirectoryName(directory),
          local: { ...workspace.local, directory },
        };
      });
      return changed ? next : previous;
    });
  }
  function localTerminalSelected(id: string, session: LocalTerminalSession) {
    setWorkspaces((previous) =>
      previous.map((workspace) => {
        if (workspace.id !== id || !workspace.local) return workspace;
        if (
          workspace.sessionID === session.id &&
          workspace.local.directory === session.directory &&
          workspace.local.kind === session.kind
        )
          return workspace;
        return {
          ...workspace,
          sessionID: session.id,
          name: workspace.local.renamed ? workspace.name : localDirectoryName(session.directory),
          local: {
            ...workspace.local,
            shell: session.shell,
            kind: session.kind,
            directory: session.directory,
            hostname: session.hostname,
          },
        };
      }),
    );
  }
  function closeCurrentTab() {
    if (settings) {
      setSettings(false);
      return;
    }
    if (current?.ssh?.current?.workspaceAction('closeContent')) return;
    if (current?.local) {
      current.local.terminal.current?.closeTerminal();
      return;
    }
    closeWorkspace();
  }
  function newTerminal() {
    if (current?.local && !settings) {
      current.local.terminal.current?.newTerminal();
      return;
    }
    if (current?.ssh && !settings) {
      current.ssh.current?.workspaceAction('newTerminal');
      return;
    }
    const shell =
      localShells.find((shell) => shell.name === current?.local?.shell) || localShells[0];
    if (shell) void openLocalShell(shell.id);
  }
  function newLocalTerminal() {
    const kind = current?.local?.kind || localShells[0]?.id;
    if (kind) void openLocalShell(kind);
  }
  return {
    localShells,
    openingLocal,
    openLocalShell,
    localLauncher,
    localTerminalSelected,
    closeCurrentTab,
    newTerminal,
    newLocalTerminal,
  };
}
