import type { SSHWorkspaceProps } from './SSHWorkspace';
import { useTranslation } from 'react-i18next';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useEffect, useRef, useState } from 'react';
import type { Document } from '../../../bindings/github.com/Sanjeever/termquay/internal/files/models';
import { type TerminalHandle } from '../terminal/TerminalView';
import { type PaneColumns } from './WorkspacePanes';
import useSSHReconnect from '../connections/useSSHReconnect';
import { type SudoAuthorization } from './SudoAuthorizationDialog';
import useFileDrafts from './useFileDrafts';
import { CreateTmuxTerminal } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { CommandAttention } from '../terminal/commandAttention';
import { SetWorkspaceBrowseOnly } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { GetRemoteEnvironment } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { RemoteEnvironment } from '../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models';
import type { Draft } from './fileDrafts';
export type WorkspacePanel = 'files' | 'monitor' | 'ai';
export const minimumDockSpace = 260;
export const rightDockMinimum = { monitor: 220, ai: 300 };
export default function useSSHWorkspace(props: SSHWorkspaceProps) {
  const {
    id,
    sessionID,
    connectionID,
    target,
    state,
    shortcuts,
    initialLayout,
    visible,
    fontSize = 14,
    onDirtyChange,
    onState,
    onStateChange,
    onAttention,
    onActivate,
    onReconnect,
    onAutomaticReconnect,
    automaticReconnect,
    onCancelReconnect,
    onAISettings,
    aiState,
    onSnippets,
    busy,
  } = props;
  useTranslation();
  const reconnect = useSSHReconnect(
    sessionID,
    state,
    busy,
    onAutomaticReconnect,
    automaticReconnect,
  );
  let terminalIndex = 0;
  const initialIDs = (initialLayout?.tabs || []).map((tab, index) =>
    tab.kind === 'file'
      ? tab.path
      : terminalIndex++ === 0
        ? sessionID
        : `restore-terminal-${index}`,
  );
  const [error, setError] = useMessageState('');
  const [probe, setProbe] = useState<{ session: string; environment: RemoteEnvironment }>();
  const remote = probe?.session === sessionID ? probe.environment : undefined;
  const notify = useRef(props.onEnvironment);
  notify.current = props.onEnvironment;
  useEffect(() => {
    if (state !== 'connected') return;
    let active = true;
    const request = GetRemoteEnvironment(sessionID);
    request
      .then((environment) => {
        if (!active) return;
        setProbe({ session: sessionID, environment });
        notify.current?.(environment);
      })
      .catch((e) => {
        if (active) setError(e);
      });
    return () => {
      active = false;
      request.cancel();
    };
  }, [sessionID, state, setError]);
  const disposed = useRef(false);
  const instance = useRef(sessionID);
  instance.current = sessionID;
  const [browseOnly, setBrowseOnly] = useState(false);
  const [changingMode, setChangingMode] = useState(false);
  const {
    drafts,
    draftsRef,
    updateDrafts,
    reads,
    saves,
    save: saveFile,
    rereading,
    setRereading,
    requestReload,
    reread,
  } = useFileDrafts({ sessionID, disposed, instance, authorizeSudo, setError });
  const [downloadErrors, setDownloadErrors] = useState<Record<string, unknown>>({});
  useEffect(() => setDownloadErrors({}), [sessionID]);
  function clearDownloadError(path: string) {
    setDownloadErrors((previous) => {
      const next = { ...previous };
      delete next[path];
      return next;
    });
  }
  function authorizeSudo(path: string, encoding: string, operation: 'open' | 'read' | 'save') {
    if (sudoAnswer.current) return Promise.resolve(undefined);
    return new Promise<SudoAuthorization | undefined>((resolve) => {
      sudoAnswer.current = resolve;
      setSudoPrompt({ path, encoding, operation });
    });
  }
  function answerSudo(value?: SudoAuthorization) {
    const answer = sudoAnswer.current;
    sudoAnswer.current = undefined;
    setSudoPrompt(undefined);
    answer?.(value);
  }
  useEffect(() => {
    setSudoPrompt(undefined);
    return () => {
      sudoAnswer.current?.();
      sudoAnswer.current = undefined;
    };
  }, [sessionID]);
  /* oxlint-disable react/exhaustive-deps -- Reapply the current browsing mode on reconnect; explicit mode changes already update the backend. */
  useEffect(() => {
    if (browseOnly) SetWorkspaceBrowseOnly(sessionID, true).catch((e) => setError(e));
  }, [sessionID, setError]);
  /* oxlint-enable react/exhaustive-deps */
  const [selection, setSelection] = useState<string[]>(() =>
    initialLayout
      ? [0, 1, 2, 3].map(
          (pane) =>
            initialIDs[
              pane < 2
                ? initialLayout.selected[pane]
                : (initialLayout.split_columns?.selected?.[pane - 2] ?? -1)
            ] || '',
        )
      : [sessionID, '', '', ''],
  );
  const [activePane, setActivePane] = useState(initialLayout?.active_pane || 0);
  const [paneAssignments, setPaneAssignments] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      (initialLayout?.tabs || []).map((tab, index) => [initialIDs[index], tab.pane]),
    ),
  );
  const [split, setSplit] = useState(initialLayout?.split || false);
  const [splitDirection, setSplitDirection] = useState<'rows' | 'columns'>(
    initialLayout ? (initialLayout.split_direction === 'rows' ? 'rows' : 'columns') : 'rows',
  );
  const [splitColumns, setSplitColumns] = useState<PaneColumns | undefined>(() => {
    const mode = initialLayout?.split_columns?.mode;
    return mode === 'bottom' || mode === 'grid' ? mode : undefined;
  });
  const [columnRatio, setColumnRatio] = useState(initialLayout?.split_columns?.ratio ?? 50);
  const [maximized, setMaximized] = useState(initialLayout?.maximized || false);
  const [ratio, setRatio] = useState(initialLayout?.ratio || 50);
  const [terminals, setTerminals] = useState<string[]>(
    !initialLayout || initialLayout.tabs?.some((t) => t.kind === 'terminal') ? [sessionID] : [],
  );
  const [attention, setAttention] = useState<Record<string, CommandAttention | undefined>>({});
  useEffect(() => {
    setAttention((previous) =>
      Object.keys(previous).every((id) => terminals.includes(id))
        ? previous
        : Object.fromEntries(Object.entries(previous).filter(([id]) => terminals.includes(id))),
    );
  }, [terminals]);
  const attentionCallback = useRef(onAttention);
  attentionCallback.current = onAttention;
  useEffect(() => {
    const states = terminals.map((id) => attention[id]);
    attentionCallback.current?.(
      states.includes('failed')
        ? 'failed'
        : states.includes('running')
          ? 'running'
          : states.includes('completed')
            ? 'completed'
            : undefined,
    );
  }, [attention, terminals]);
  const [tmuxBindings, setTmuxBindings] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (initialLayout?.tabs || []).flatMap((tab, index) =>
        tab.tmux_session ? [[initialIDs[index], tab.tmux_session]] : [],
      ),
    ),
  );
  const tmuxAttached = useRef(new Set<string>());
  const tmuxRequest = useRef<ReturnType<typeof CreateTmuxTerminal>>();
  const [fileOrder, setFileOrder] = useState(
    (initialLayout?.tabs || []).filter((t) => t.kind === 'file').map((t) => t.path),
  );
  const tabHistory = useRef(new Set<string>());
  const [pinned, setPinned] = useState<string[]>([]);
  const [singleClickPreview, setSingleClickPreview] = useState(false);
  const [previewPath, setPreviewPath] = useState('');
  const [fileViews, setFileViews] = useState<Record<string, 'text' | 'image'>>({});
  const [markdownAnchor, setMarkdownAnchor] = useState<{
    path: string;
    hash: string;
    sequence: number;
  }>();
  const [restoring, setRestoring] = useState(!!initialLayout);
  const [restoreReady, setRestoreReady] = useState(!initialLayout);
  const [restoreEpoch, setRestoreEpoch] = useState(0);
  const [pendingErrors, setPendingErrors] = useState<
    Record<string, { message: unknown; code: string; encoding: string }>
  >({});
  const restoreApplied = useRef(!initialLayout);
  const terminalOwners = useRef(new Map([[sessionID, sessionID]]));
  const terminalShells = useRef(new Map<string, string>());
  function shellFor(id: string) {
    return terminalShells.current.get(id) ?? (remote?.initial_shell || remote?.default_shell || '');
  }
  const [directory, setDirectory] = useState(initialLayout?.directory || '');
  const quickFiles = useRef<() => string[]>(null);
  const [followDirectory, setFollowDirectory] = useState(false);
  const [directoryRequest, setDirectoryRequest] = useState<{
    path: string;
    sequence: number;
    locate?: boolean;
  }>();
  const [fileJump, setFileJump] = useState<{ path: string; line: number; sequence: number }>();
  const terminalDirectories = useRef(new Map<string, string>());
  const [directorySetups, setDirectorySetups] = useState<
    Record<string, 'waiting' | 'inserted' | 'ready'>
  >({});
  const [preparing, setPreparing] = useState(false);
  const [closing, setClosing] = useState('');
  const [directSavePath, setDirectSavePath] = useState('');
  const [conflict, applyConflict] = useState('');
  const [review, setReview] = useState<{ draft: Draft; content: string; owner: string }>();
  const [sudoPrompt, setSudoPrompt] = useState<{
    path: string;
    encoding: string;
    operation: 'open' | 'read' | 'save';
  }>();
  const sudoAnswer = useRef<(value?: SudoAuthorization) => void>();
  const [sudoConflict, setSudoConflict] = useState<Document>();
  const [creating, setCreating] = useState(false);
  const [toolbarHost, setToolbarHost] = useState<HTMLDivElement | null>(null);
  const terminalHandles = useRef(new Map<string, TerminalHandle>());
  const filesToggle = useRef<HTMLButtonElement>(null);
  const monitorToggle = useRef<HTMLButtonElement>(null);
  const aiToggle = useRef<HTMLButtonElement>(null);
  const tunnelsToggle = useRef<HTMLButtonElement>(null);
  const dirtyCallback = useRef(onDirtyChange);
  dirtyCallback.current = onDirtyChange;
  const stateCallback = useRef(onState);
  stateCallback.current = onState;
  const changeCallback = useRef(onStateChange);
  changeCallback.current = onStateChange;
  return {
    resources: props.resources,
    id,
    remote,
    sessionID,
    connectionID,
    target,
    state,
    shortcuts,
    initialLayout,
    visible,
    fontSize,
    onActivate,
    onReconnect,
    automaticReconnect,
    onCancelReconnect,
    onAISettings,
    aiState,
    onSnippets,
    busy,
    reconnect,
    initialIDs,
    error,
    setError,
    disposed,
    instance,
    browseOnly,
    setBrowseOnly,
    changingMode,
    setChangingMode,
    drafts,
    draftsRef,
    updateDrafts,
    reads,
    saves,
    saveFile,
    rereading,
    setRereading,
    requestReload,
    reread,
    authorizeSudo,
    downloadErrors,
    setDownloadErrors,
    clearDownloadError,
    selection,
    setSelection,
    activePane,
    setActivePane,
    paneAssignments,
    setPaneAssignments,
    split,
    setSplit,
    splitDirection,
    setSplitDirection,
    splitColumns,
    setSplitColumns,
    columnRatio,
    setColumnRatio,
    maximized,
    setMaximized,
    ratio,
    setRatio,
    terminals,
    setTerminals,
    attention,
    setAttention,
    tmuxBindings,
    setTmuxBindings,
    tmuxAttached,
    tmuxRequest,
    fileOrder,
    setFileOrder,
    tabHistory,
    pinned,
    setPinned,
    singleClickPreview,
    setSingleClickPreview,
    previewPath,
    setPreviewPath,
    fileViews,
    setFileViews,
    markdownAnchor,
    setMarkdownAnchor,
    restoring,
    setRestoring,
    restoreReady,
    setRestoreReady,
    restoreEpoch,
    setRestoreEpoch,
    pendingErrors,
    setPendingErrors,
    restoreApplied,
    terminalOwners,
    terminalShells,
    shellFor,
    directory,
    setDirectory,
    quickFiles,
    followDirectory,
    setFollowDirectory,
    directoryRequest,
    setDirectoryRequest,
    fileJump,
    setFileJump,
    terminalDirectories,
    directorySetups,
    setDirectorySetups,
    preparing,
    setPreparing,
    closing,
    setClosing,
    directSavePath,
    setDirectSavePath,
    conflict,
    applyConflict,
    review,
    setReview,
    sudoPrompt,
    sudoConflict,
    setSudoConflict,
    answerSudo,
    creating,
    setCreating,
    toolbarHost,
    setToolbarHost,
    terminalHandles,
    filesToggle,
    monitorToggle,
    aiToggle,
    tunnelsToggle,
    dirtyCallback,
    stateCallback,
    changeCallback,
  };
}
