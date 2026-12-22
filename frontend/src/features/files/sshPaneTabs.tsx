import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHPanes from './useSSHPanes';
import type useSSHTabs from './useSSHTabs';

import { t as translate } from '../../i18n/index.ts';
import PaneTabs from './PaneTabs';
import { shortcutLabel } from '../../lib/shortcuts';
import { fileTabContexts } from './fileTypes';
import { isDirty } from './fileDrafts';

export default function sshPaneTabs(
  workspace: ReturnType<typeof useSSHWorkspace>,
  panes: ReturnType<typeof useSSHPanes>,
  tabActions: ReturnType<typeof useSSHTabs>,
) {
  const {
    sessionID,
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
    tmuxBindings,
    fileOrder,
    pinned,
    setPinned,
    previewPath,
    setPreviewPath,
    restoring,
    terminalOwners,
    creating,
  } = workspace;
  const { tabIDs, paneCount, paneFor, paneSelected, active, panePosition } = panes;
  const { newTerminal, activate, closeTab } = tabActions;
  const fileContexts = fileTabContexts(fileOrder);
  const tabs = tabIDs.map((path) => {
    const draft = drafts.find((d) => d.path === path);
    const terminal = terminals.includes(path);
    const ended =
      terminal && (terminalOwners.current.get(path) !== sessionID || state === 'disconnected');
    return {
      id: path,
      label: terminal
        ? `${tmuxBindings[path] ? `tmux · ${tmuxBindings[path]}` : translate('files:terminal', { value1: terminals.indexOf(path) + 1 })}${ended ? translate('files:disconnected2') : ''}`
        : path.split('/').pop() || path,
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
        onClose={closeTab}
        onNew={() => void newTerminal(pane)}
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
