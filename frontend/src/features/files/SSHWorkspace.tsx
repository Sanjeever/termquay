import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';

import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useState,
  type CSSProperties,
} from 'react';
import { Button } from '../../components/ui';
import { CloseWorkspace } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { type TerminalAction } from '../terminal/TerminalView';
import ErrorNotice from '../../components/ErrorNotice';
import type {
  RecoveryDraftInput,
  Snippet,
  SSHLayout,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import WorkspacePanes from './WorkspacePanes';
import { type Shortcuts } from '../../lib/shortcuts';
import { isDirty } from './fileDrafts';
import type { CommandAttention } from '../terminal/commandAttention';
import useSSHWorkspace from './useSSHWorkspace';
import useSSHDocks, { type LeftTool } from './useSSHDocks';
import useSSHPanes from './useSSHPanes';
import useSSHTabs from './useSSHTabs';
import useSSHFiles from './useSSHFiles';
import useSSHSession from './useSSHSession';
import sshPaneTabs from './sshPaneTabs';
import SSHSessionToolbar from './SSHSessionToolbar';
import SSHFilePanel from './SSHFilePanel';
import SSHTerminals from './SSHTerminals';
import SSHDocuments from './SSHDocuments';
import SSHSidePanels from './SSHSidePanels';
import { AttachmentContext } from '../ai/AttachContext';
import type { Reference } from '../../../bindings/github.com/Sanjeever/termquay/internal/ai/models';
import SSHFileDialogs from './SSHFileDialogs';

export type SSHWorkspaceHandle = {
  sudoEdit(): void;
  workspaceAction(action: 'switchPane' | 'closeContent' | 'newTerminal'): boolean;
  layout(): SSHLayout;
  hasDirty(): boolean;
  recoveryDrafts(): RecoveryDraftInput[] | null;
  insertionTarget(): string;
  insert(text: string, target: string): boolean;
  appendQuickInput(text: string, target: string): boolean;
  focus(): void;
  saveAll(): Promise<boolean>;
  prepareReconnect(): Promise<boolean>;
  showFiles(focusPath?: boolean): void;
  toggleSidebar(): void;
  toggleConnections(): void;
  quickFiles(): string[];
  openFile(path: string): void;
  activateTab(id: string): void;
  searchFiles(): void;
  toggleBottomTerminal(): void;
  pairFileAndTerminal(): void;
  locateDirectory(path: string): void;
  toggleMonitor(): void;
  toggleAI(): void;
  showAI(): void;
  attach(reference: Reference): void;
  toggleFocus(): void;
  terminalAction(action: TerminalAction): void;
};
export type SSHPanelState = {
  /** Left panel currently on screen, including temporary narrow views. */
  tool: LeftTool | null;
  /** Whether the focus layout is enabled. */
  focus: boolean;
  /** Whether a terminal is docked below the file editor. */
  stacked: boolean;
};
export type SSHWorkspaceProps = {
  /** Shortcuts scoped to the current SSH instance. */
  resources?: {
    socket?: string;
    services: import('../../../bindings/github.com/Sanjeever/termquay/internal/app/models').TunnelPreset[];
    serviceError: string;
    openContainer(id: string): void;
    openService(
      entry: import('../../../bindings/github.com/Sanjeever/termquay/internal/app/models').TunnelPreset,
    ): Promise<void>;
    manageServices(): void;
  };
  onEnvironment?(
    environment: import('../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models').RemoteEnvironment,
  ): void;
  id: string;
  sessionID: string;
  connectionID: string;
  target: string;
  state: string;
  shortcuts: Shortcuts;
  initialLayout?: SSHLayout;
  connectionHost?: React.RefCallback<HTMLDivElement>;
  onPanelsChange?(id: string, panels: SSHPanelState): void;
  onTabsChange?(id: string, active: string, files: string[], terminals: string[]): void;
  visible: boolean;
  fontSize?: number;
  onDirtyChange(dirty: boolean): void;
  onState(state: string): void;
  onStateChange(): void;
  onAttention?(state?: CommandAttention): void;
  onActivate?(): void;
  onReconnect(): void;
  onAutomaticReconnect(): Promise<{ ok: boolean; retryable: boolean }>;
  automaticReconnect: boolean;
  onCancelReconnect(): void;
  onAISettings(): void;
  aiState?: string;
  onSnippets(draftTerminal?: string): void;
  snippetActions?: {
    items: Snippet[];
    error: string;
    insert(id: string, terminal: string): void;
    manage(): void;
  };
  busy: boolean;
};
const SSHWorkspace = forwardRef<SSHWorkspaceHandle, SSHWorkspaceProps>(
  function SSHWorkspace(props, ref) {
    const workspace = useSSHWorkspace(props);
    const docks = useSSHDocks(workspace);
    const panes = useSSHPanes(workspace, docks);
    const tabActions = useSSHTabs(workspace, docks, panes);
    const files = useSSHFiles(workspace, docks, panes, tabActions);
    useSSHSession(workspace, files, docks, panes);
    const tabStrip = sshPaneTabs(workspace, panes, tabActions);
    const {
      sessionID,
      state,
      fontSize,
      error,
      setError,
      disposed,
      draftsRef,
      saves,
      split,
      splitDirection,
      splitColumns,
      columnRatio,
      setColumnRatio,
      maximized,
      ratio,
      setRatio,
      terminals,
      tmuxBindings,
      tmuxAttached,
      restoring,
      restoreReady,
      setRestoreEpoch,
      restoreApplied,
      terminalOwners,
      setDirectoryRequest,
      preparing,
      setPreparing,
      sudoPrompt,
      creating,
      terminalHandles,
    } = workspace;
    const { save, openSudo } = files;
    const {
      filesWidth,
      setFocus,
      dockSpace,
      narrow,
      setNarrowPanel,
      panels,
      terminalWidth,
      lastContentFocus,
      toolView,
      leftShown,
      aiShown,
      showFiles,
      toggleMonitor,
      toggleAI,
    } = docks;
    const {
      center,
      tabIDs,
      paneCount,
      paneFor,
      active,
      focusTab,
      setActive,
      shown,
      panePosition,
      layout,
    } = panes;
    const { attachTmux, closeTab, workspaceAction } = tabActions;
    const { inlineTabs, paneTabs } = tabStrip;
    const { onTabsChange, onPanelsChange, id } = props;
    const { fileOrder } = workspace;
    const { activeTool, focus } = docks;
    const { stacked } = tabActions;
    useLayoutEffect(() => {
      onPanelsChange?.(id, { tool: activeTool, focus, stacked });
    }, [onPanelsChange, id, activeTool, focus, stacked]);
    useLayoutEffect(() => {
      onTabsChange?.(id, active, fileOrder, terminals);
    }, [onTabsChange, id, active, fileOrder, terminals]);
    useImperativeHandle(ref, () => ({
      sudoEdit: () => {
        void openSudo();
      },
      workspaceAction,
      layout,
      hasDirty: () => draftsRef.current.some((d) => isDirty(d)),
      recoveryDrafts: () =>
        restoreReady
          ? draftsRef.current
              .filter((d) => isDirty(d))
              .map((d) => ({
                path: d.path,
                content: d.content,
                encoding: d.encoding,
                line_ending: d.line_ending,
                bom: d.bom,
              }))
          : null,
      insertionTarget: () => (terminalHandles.current.has(active) ? active : ''),
      insert: (text, target) =>
        target === active ? terminalHandles.current.get(target)?.insert(text) || false : false,
      appendQuickInput: (text, target) =>
        target === active && terminalOwners.current.get(target) === sessionID
          ? terminalHandles.current.get(target)?.appendQuickInput?.(text) || false
          : false,
      focus: () => {
        const focused = document.activeElement;
        if (
          !panels.current?.contains(focused) ||
          !focused?.closest('[data-workspace-panel]:not([hidden])')
        )
          focusTab();
      },
      showFiles,
      toggleSidebar: docks.toggleSidebar,
      toggleConnections: () => docks.toggleLeft('connections'),
      quickFiles: () => [...new Set([...fileOrder, ...(workspace.quickFiles.current?.() || [])])],
      openFile(path) {
        if (state !== 'connected') return;
        void files.openPath(path).catch(setError);
      },
      activateTab(id) {
        if (!tabIDs.includes(id)) return;
        setNarrowPanel(null);
        tabActions.activate(id);
      },
      searchFiles: () => {
        if (state === 'connected') docks.showLeft('search');
      },
      toggleBottomTerminal: tabActions.toggleBottomTerminal,
      pairFileAndTerminal: panes.pairFileAndTerminal,
      locateDirectory: (path) => {
        showFiles();
        setDirectoryRequest((previous) => ({
          path,
          sequence: (previous?.sequence || 0) + 1,
          locate: true,
        }));
      },
      toggleMonitor,
      toggleAI,
      attach: (reference) => {
        if (state !== 'connected' || reference.workspace !== sessionID || docks.aiSettings.locked)
          return;
        if (!docks.aiEnabled) {
          props.onAISettings();
          return;
        }
        docks.queueAIReference(reference);
      },
      showAI: () => {
        if (!aiShown) toggleAI();
      },
      terminalAction: (action) => terminalHandles.current.get(active)?.action(action),
      toggleFocus: () => setFocus((prev) => !prev),
      async prepareReconnect() {
        if (terminals.length >= 16) {
          setError(uiMessage('files:retainedTerminalLimitReached16CloseEndedTabs'));
          return false;
        }
        if (saves.current.size || creating || preparing || restoring || sudoPrompt) {
          setError(uiMessage('files:waitForSavingRestorationOrTerminalCreationTo'));
          return false;
        }
        setPreparing(true);
        try {
          await CloseWorkspace(sessionID);
          return !disposed.current;
        } finally {
          setPreparing(false);
        }
      },
      async saveAll() {
        for (const draft of draftsRef.current) {
          if (!(await save(draft.path))) {
            setActive(draft.path);
            return false;
          }
        }
        return !draftsRef.current.some((d) => isDirty(d));
      },
    }));
    return (
      <div
        className="ssh-workspace"
        onKeyDown={(event) => {
          if (
            event.key === 'Escape' &&
            toolView &&
            !event.defaultPrevented &&
            !event.nativeEvent.isComposing &&
            !(event.target as HTMLElement).closest(
              'input:not([data-remote-path-input]),textarea,[role=dialog],[role=menu],[role=listbox]',
            )
          ) {
            event.preventDefault();
            setNarrowPanel(null);
          }
        }}
      >
        <AttachmentContext.Provider
          value={
            docks.aiEnabled && state === 'connected'
              ? { workspace: sessionID, attach: docks.queueAIReference }
              : null
          }
        >
          <SSHSessionToolbar
            hasSnippets={!!props.snippetActions}
            workspace={workspace}
            docks={docks}
            panes={panes}
            tabActions={tabActions}
            tabStrip={tabStrip}
          />
          <div
            ref={panels}
            className={`ssh-panels ssh-panels-live${narrow ? ' ssh-panels-narrow' : ''}${toolView ? ' ssh-panels-tool-view' : ''}`}
            style={
              {
                '--workspace-dock-space': `${dockSpace}px`,
                '--workspace-right-dock-space': `${dockSpace - (leftShown ? Math.min(filesWidth, dockSpace) : 0)}px`,
              } as CSSProperties
            }
          >
            <div
              ref={terminalWidth}
              className="ssh-terminal-width"
              aria-hidden="true"
              style={{ fontSize }}
            />
            <SSHFilePanel
              connectionHost={props.connectionHost}
              workspace={workspace}
              files={files}
              docks={docks}
              panes={panes}
              tabActions={tabActions}
              snippets={props.snippetActions}
            />
            <div
              className="ssh-center"
              ref={center}
              aria-hidden={toolView ? true : undefined}
              onFocusCapture={(event) => {
                if (
                  event.target instanceof HTMLElement &&
                  event.currentTarget.contains(event.target)
                ) {
                  lastContentFocus.current = event.target;
                }
              }}
            >
              <ErrorNotice
                message={error}
                onDismiss={() => setError('')}
                className="connection-feedback"
              />
              {!restoreReady && !restoring && (
                <Button
                  size="sm"
                  onPress={() => {
                    restoreApplied.current = false;
                    setRestoreEpoch((v) => v + 1);
                  }}
                >
                  {translate('files:retryLoadingLocalDrafts')}
                </Button>
              )}
              {restoring && (
                <div className="session-status" role="status">
                  {translate('files:restoringFileAndTerminalEntries')}
                </div>
              )}
              {!tabIDs.length && (
                <div className="workspace-empty">
                  {translate('files:createATerminalOrOpenAFileFrom')}
                </div>
              )}
              <WorkspacePanes
                split={split}
                direction={splitDirection}
                maximized={maximized}
                ratio={ratio}
                onRatio={setRatio}
                tabHeight={inlineTabs ? 0 : 32}
                columns={
                  splitColumns
                    ? { mode: splitColumns, ratio: columnRatio, onRatio: setColumnRatio }
                    : undefined
                }
              >
                {terminals
                  .filter(
                    (terminal) => tmuxBindings[terminal] && !tmuxAttached.current.has(terminal),
                  )
                  .map((terminal) => (
                    <div
                      className="terminal-tab workspace-empty"
                      data-tab-id={terminal}
                      key={`tmux-${terminal}`}
                      hidden={!shown(terminal)}
                      style={panePosition(paneFor(terminal))}
                    >
                      <span>tmux · {tmuxBindings[terminal]}</span>
                      <Button
                        size="sm"
                        isDisabled={state !== 'connected' || creating || restoring}
                        onPress={() => {
                          void attachTmux(tmuxBindings[terminal], terminal);
                        }}
                      >
                        {translate('files:reattach')}
                      </Button>
                      <Button size="sm" variant="light" onPress={() => closeTab(terminal)}>
                        {translate('files:closeEntry')}
                      </Button>
                    </div>
                  ))}
                {!inlineTabs && Array.from({ length: paneCount }, (_, pane) => paneTabs(pane))}
                <SSHTerminals
                  workspace={workspace}
                  docks={docks}
                  panes={panes}
                  files={files}
                  tabActions={tabActions}
                />
                <SSHDocuments
                  workspace={workspace}
                  files={files}
                  panes={panes}
                  tabActions={tabActions}
                />
                {panes.dragged && <PaneDropTargets panes={panes} />}
              </WorkspacePanes>
            </div>
            <SSHSidePanels workspace={workspace} docks={docks} files={files} />
          </div>
          <SSHFileDialogs workspace={workspace} files={files} tabActions={tabActions} />
        </AttachmentContext.Provider>
      </div>
    );
  },
);

export default SSHWorkspace;

function PaneDropTargets({ panes }: { panes: ReturnType<typeof useSSHPanes> }) {
  const [over, setOver] = useState('');
  const split = panes.paneCount > 1;
  const targets = split
    ? Array.from({ length: panes.paneCount }, (_, index) => String(index))
    : ['left', 'right', 'top', 'bottom'];
  return (
    <>
      {targets.map((target, index) => (
        <div
          key={target}
          className="pane-drop-target"
          data-side={split ? undefined : target}
          data-over={over === target}
          aria-hidden="true"
          style={split ? panes.panePosition(index) : undefined}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            setOver(target);
          }}
          onDragLeave={() => setOver('')}
          onDrop={(event) => {
            event.preventDefault();
            if (split) panes.dropTab(index);
            else panes.dropTab(index % 2, index < 2 ? 'columns' : 'rows');
          }}
        />
      ))}
    </>
  );
}
