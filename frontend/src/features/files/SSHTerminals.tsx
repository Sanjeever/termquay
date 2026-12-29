import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHDocks from './useSSHDocks';
import type useSSHPanes from './useSSHPanes';
import type useSSHFiles from './useSSHFiles';
import type useSSHTabs from './useSSHTabs';

import TerminalView from '../terminal/TerminalView';

export default function SSHTerminals({
  workspace,
  docks,
  panes,
  files,
  tabActions,
}: {
  workspace: ReturnType<typeof useSSHWorkspace>;
  docks: ReturnType<typeof useSSHDocks>;
  panes: ReturnType<typeof useSSHPanes>;
  files: ReturnType<typeof useSSHFiles>;
  tabActions: ReturnType<typeof useSSHTabs>;
}) {
  const {
    sessionID,
    target,
    state,
    visible,
    fontSize,
    onActivate,
    onSnippets,
    activePane,
    terminals,
    setAttention,
    tmuxBindings,
    tmuxAttached,
    restoring,
    terminalOwners,
    creating,
    terminalHandles,
    changeCallback,
  } = workspace;
  const { aiEnabled, queueAIReference } = docks;
  const { paneFor, setActive, shown, panePosition } = panes;
  const { terminalDirectoryStatus, terminalDirectory, openTerminalFile } = files;
  const { attachTmux, unbindTmux, activate, paneActivation } = tabActions;

  return (
    <>
      {terminals
        .filter((terminal) => !tmuxBindings[terminal] || tmuxAttached.current.has(terminal))
        .map((terminal) => (
          <div
            className={`terminal-tab ${activePane === paneFor(terminal) ? 'focused-pane' : ''}`}
            data-tab-id={terminal}
            hidden={!shown(terminal)}
            style={panePosition(paneFor(terminal))}
            {...paneActivation(terminal)}
            key={terminal}
          >
            <TerminalView
              toolbarHost={workspace.toolbarHost}
              showTools={
                !!workspace.toolbarHost &&
                (panes.active === terminal ||
                  (!terminals.includes(panes.active) && terminals.find(shown) === terminal))
              }
              onAIReference={
                aiEnabled &&
                state === 'connected' &&
                terminalOwners.current.get(terminal) === sessionID
                  ? queueAIReference
                  : undefined
              }
              ref={(handle) => {
                if (handle) terminalHandles.current.set(terminal, handle);
                else terminalHandles.current.delete(terminal);
              }}
              id={terminal}
              remoteShell={workspace.shellFor(terminal)}
              workspace={terminalOwners.current.get(terminal) || sessionID}
              tmuxSession={tmuxBindings[terminal]}
              tmuxAttached={tmuxAttached.current.has(terminal)}
              tmuxAvailable={state === 'connected' && !creating && !restoring}
              onTmuxAttach={
                workspace.remote?.os === 'windows'
                  ? undefined
                  : (name) => attachTmux(name, terminal)
              }
              onTmuxUnbind={() => unbindTmux(terminal)}
              host={target
                .slice(target.lastIndexOf('@') + 1, target.lastIndexOf(':'))
                .replace(/^\[|\]$/g, '')}
              onDirectory={(path, host) => terminalDirectory(terminal, path, host)}
              onFollowDirectory={
                state === 'connected' &&
                terminalOwners.current.get(terminal) === sessionID &&
                workspace.directorySetups[terminal] === 'ready'
                  ? () => {
                      if (!workspace.terminalDirectories.current.has(terminal)) return;
                      setActive(terminal);
                      workspace.setFollowDirectory(true);
                      docks.showFiles();
                    }
                  : undefined
              }
              onDirectoryStatus={(status) => terminalDirectoryStatus(terminal, status)}
              onFile={
                state === 'connected' && terminalOwners.current.get(terminal) === sessionID
                  ? openTerminalFile
                  : undefined
              }
              onSnippets={() => {
                setActive(terminal);
                onSnippets();
              }}
              quickInputAvailable={
                state === 'connected' && terminalOwners.current.get(terminal) === sessionID
              }
              onQuickInputSnippets={() => {
                setActive(terminal);
                onSnippets(terminal);
              }}
              onAttention={(value) =>
                setAttention((previous) =>
                  previous[terminal] === value ? previous : { ...previous, [terminal]: value },
                )
              }
              onActivate={() => {
                activate(terminal);
                onActivate?.();
              }}
              onConnectionChange={() => changeCallback.current()}
              visible={visible && shown(terminal)}
              focusOnShow={activePane === paneFor(terminal)}
              fontSize={fontSize}
            />
          </div>
        ))}
    </>
  );
}
