import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHPanes from './useSSHPanes';
import type useSSHTabs from './useSSHTabs';

import { t as translate } from '../../i18n/index.ts';
import PaneTabs from './PaneTabs';
import { shortcutLabel } from '../../lib/shortcuts';
import { fileTabContexts } from './fileTypes';
import { isDirty } from './fileDrafts';

export function terminalLabel(workspace: ReturnType<typeof useSSHWorkspace>, id: string) {
  const { terminalOwners, sessionID, state, tmuxBindings, terminals } = workspace;
  const ended = terminalOwners.current.get(id) !== sessionID || state === 'disconnected';
  const shell = workspace.shellFor(id);
  const path = workspace.terminalDirectories.current.get(id);
  if (path && !tmuxBindings[id]) {
    const paths = terminals
      .filter((key) => !tmuxBindings[key])
      .map((key) => workspace.terminalDirectories.current.get(key) || '');
    const parent = fileTabContexts(paths.filter(Boolean)).get(path);
    const suffix =
      paths.filter((item) => item === path).length > 1 ? ' · ' + (terminals.indexOf(id) + 1) : '';
    const label = (path.split('/').pop() || path) + (parent ? ' · ' + parent : '') + suffix;
    return ended ? label + translate('files:disconnected2') : label;
  }
  const interpreter =
    workspace.remote?.os === 'windows' && shell
      ? { cmd: 'cmd', powershell: 'Windows PowerShell', pwsh: 'PowerShell 7' }[shell]
      : undefined;
  const label = tmuxBindings[id]
    ? `tmux · ${tmuxBindings[id]}`
    : interpreter
      ? interpreter + ' ' + (terminals.indexOf(id) + 1)
      : translate('files:terminal', { value1: terminals.indexOf(id) + 1 });
  return ended ? label + translate('files:disconnected2') : label;
}

export default function sshPaneTabs(
  workspace: ReturnType<typeof useSSHWorkspace>,
  panes: ReturnType<typeof useSSHPanes>,
  tabActions: ReturnType<typeof useSSHTabs>,
) {
  const {
    state,
    shortcuts,
    drafts,
    activePane,
    split,
    splitDirection,
    splitColumns,
    maximized,
    terminals,
    attention,
    fileOrder,
    pinned,
    setPinned,
    previewPath,
    setPreviewPath,
    restoring,
    creating,
  } = workspace;
  const { tabIDs, paneCount, paneFor, paneSelected, active, panePosition } = panes;
  const { newTerminal, activate, closeTab } = tabActions;
  const fileContexts = fileTabContexts(fileOrder);
  const tabs = tabIDs.map((path) => {
    const draft = drafts.find((d) => d.path === path);
    const terminal = terminals.includes(path);
    return {
      id: path,
      label: terminal ? terminalLabel(workspace, path) : path.split('/').pop() || path,
      directory: terminal ? workspace.terminalDirectories.current.get(path) : undefined,
      context: terminal ? undefined : fileContexts.get(path),
      pinned: pinned.includes(path),
      preview: path === previewPath,
      terminal,
      attention: terminal ? attention[path] : undefined,
      dirty: !!draft && isDirty(draft),
      closingDisabled: restoring || draft?.saving,
    };
  });
  const activeTab = tabs.find((tab) => tab.id === active);
  const inlineTabs = !split || maximized;
  function paneTabs(pane: number) {
    return (
      <PaneTabs
        key={`pane-${pane}`}
        pane={pane}
        solo={!split && tabs.length === 1 && tabs[0].terminal}
        newShortcut={shortcutLabel(shortcuts.newTerminal)}
        closeShortcut={shortcutLabel(shortcuts.closeContent)}
        items={tabs
          .filter((t) => paneFor(t.id) === pane)
          .sort((a, b) => Number(b.pinned) - Number(a.pinned))}
        onPin={(id) => {
          if (id === previewPath) setPreviewPath('');
          setPinned((previous) =>
            previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id],
          );
        }}
        onKeepPreview={() => setPreviewPath('')}
        selected={paneSelected[pane]}
        focused={pane === activePane}
        hidden={false}
        column={panePosition(pane, true).gridColumn}
        row={panePosition(pane, true).gridRow}
        stacked={splitDirection === 'rows'}
        numbered={!!splitColumns}
        creating={state !== 'connected' || creating || restoring || terminals.length >= 16}
        onSelect={activate}
        onDragTab={
          tabs.length > 1 && !restoring && !creating && !maximized ? panes.setDragged : undefined
        }
        onClose={closeTab}
        onNew={() => void newTerminal(pane)}
        shells={
          workspace.remote?.os === 'windows'
            ? [
                { id: 'server', label: translate('connections:serverShell') },
                ...(workspace.remote.cmd ? [{ id: 'cmd', label: 'cmd.exe' }] : []),
                ...(workspace.remote.shell === 'powershell'
                  ? [{ id: 'powershell', label: 'Windows PowerShell' }]
                  : []),
                ...(workspace.remote.pwsh ? [{ id: 'pwsh', label: 'PowerShell 7' }] : []),
              ]
            : undefined
        }
        onShell={(shell) => void newTerminal(pane, undefined, undefined, shell)}
        onSplit={
          !split && pane === 0
            ? (direction) => void newTerminal(1, direction)
            : pane === 1 && paneCount === 2 && splitDirection === 'rows'
              ? () => void newTerminal(2, 'rows', 'bottom')
              : undefined
        }
        splitDirections={pane === 1 ? ['columns'] : undefined}
      />
    );
  }
  return { activeTab, inlineTabs, paneTabs };
}
