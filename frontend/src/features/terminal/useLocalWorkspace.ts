import type { LocalWorkspaceProps, LocalTerminalSession } from './LocalTerminalWorkspace';
import { createRef, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  CloseLocalTerminal,
  GetLocalTerminalDirectory,
  OpenLocalTerminal,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { useMessageState } from '../../i18n/useMessageState';
import { type TerminalHandle } from './TerminalView';
import type { CommandAttention } from './commandAttention';
import { aggregateAttention } from './commandAttention';
import type { ProgramStatus } from './programStatus';
import { localDirectoryName } from './localTerminal';
import {
  equalPaneBoundaries,
  localPaneCount,
  localPaneNeighbor,
  localSplitPlan,
  localWorkspaceLayouts,
  type LocalWorkspaceLayout,
} from './localWorkspaceLayout';
type Session = LocalTerminalSession & {
  terminal: ReturnType<typeof createRef<TerminalHandle>>;
  ended?: boolean;
  attention?: CommandAttention;
  program?: ProgramStatus;
  title?: string;
};
export default function useLocalWorkspace(props: LocalWorkspaceProps) {
  const {
    id,
    initial,
    shells,
    visible,
    fontSize,
    onSelected,
    onStateChange,
    onAttention,
    onActivate,
    onSnippets,
    onEmpty,
  } = props;
  useTranslation();
  const [sessions, setSessions] = useState<Session[]>(() => [
    { ...initial, terminal: createRef<TerminalHandle>() },
  ]);
  // Session writers update this ref before scheduling state. A synchronous focus
  // render can still see the previous list while a split is pending.
  const latest = useRef(sessions);
  const callbacks = useRef({ onSelected, onStateChange, onAttention, onActivate, onEmpty });
  callbacks.current = { onSelected, onStateChange, onAttention, onActivate, onEmpty };
  const [panes, setPanes] = useState([initial.id]);
  const [active, setActive] = useState(initial.id);
  const [layout, setLayout] = useState<LocalWorkspaceLayout>('single');
  const [columns, setColumns] = useState<number[]>([]);
  const [rows, setRows] = useState<number[]>([]);
  const [maximized, setMaximized] = useState(false);
  const [busy, setBusy] = useState(false);
  const opening = useRef(false);
  const disposed = useRef(false);
  const [error, setError] = useMessageState('');
  const [closing, setClosing] = useState('');
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1, height: 1 });
  const drag = useRef('');
  const [dropTarget, setDropTarget] = useState('');
  const count = localPaneCount(layout);
  const dimensions = localWorkspaceLayouts[layout];
  const current = sessions.find((session) => session.id === active) ?? sessions[0];
  const selected = useRef(current);
  selected.current = current;
  const labels = sessions.map(
    (session) => session.title || `${session.shell} · ${localDirectoryName(session.directory)}`,
  );
  const sessionLabels = labels.map((label, index) =>
    labels.indexOf(label) !== labels.lastIndexOf(label) ? `${label} · ${index + 1}` : label,
  );

  function restoreTerminalFocus() {
    requestAnimationFrame(() => {
      const element = document.activeElement;
      const returnedToTrigger =
        tabs.current?.parentElement?.contains(element) &&
        element?.getAttribute('aria-expanded') === 'false';
      if (
        !disposed.current &&
        grid.current?.getClientRects().length &&
        (element === document.body || returnedToTrigger)
      )
        selected.current.terminal.current?.focus();
    });
  }

  useEffect(() => {
    tabs.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active]);

  function showSession(terminal: string) {
    if (!panes.includes(terminal))
      setPanes((previous) => previous.map((value) => (value === active ? terminal : value)));
    select(terminal);
  }

  useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
    };
  }, []);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    observer.observe(grid.current!);
    return () => observer.disconnect();
  }, []);

  function select(terminal: string, focus = true) {
    const session = latest.current.find((value) => value.id === terminal);
    if (!session) return;
    if (focus) flushSync(() => setActive(terminal));
    else setActive(terminal);
    callbacks.current.onSelected(session);
    if (focus) session.terminal.current?.focus();
  }

  function attention(terminal: string, value?: CommandAttention) {
    const next = latest.current.map((session) =>
      session.id === terminal ? { ...session, attention: value } : session,
    );
    latest.current = next;
    setSessions(next);
    const states = next.map((session) => session.attention);
    callbacks.current.onAttention(aggregateAttention(states));
  }

  async function createSession(kind: string, source: Session): Promise<Session | undefined> {
    let directory = source.kind === kind && source.directory !== '~' ? source.directory : '';
    if (source.kind === kind && kind !== 'wsl' && !source.terminal.current?.ended()) {
      directory = (await GetLocalTerminalDirectory(source.id)) || directory;
    }
    if (disposed.current) return;
    const opened = await OpenLocalTerminal(kind, directory, 100, 30);
    if (disposed.current) {
      await CloseLocalTerminal(opened.id);
      return;
    }
    const session: Session = {
      id: opened.id,
      shell: opened.name,
      kind,
      directory: opened.directory,
      hostname: opened.hostname,
      terminal: createRef<TerminalHandle>(),
    };
    latest.current = [...latest.current, session];
    setSessions(latest.current);
    // Commit selection with the new pane. TerminalView focuses its input when
    // the stream opens, after the new terminal has mounted.
    select(session.id, false);
    return session;
  }

  async function openTerminal(
    kind = current.kind,
    position = Array.from({ length: count }, (_, index) => index).find((index) => !panes[index]) ??
      panes.indexOf(active),
  ) {
    if (opening.current) return;
    opening.current = true;
    setBusy(true);
    setError('');
    try {
      const session = await createSession(kind, current);
      if (!session) return;
      setPanes((previous) => {
        const next = [...previous];
        next[Math.max(0, position)] = session.id;
        return next;
      });
    } catch (error) {
      if (!disposed.current) setError(error);
    } finally {
      opening.current = false;
      if (!disposed.current) setBusy(false);
    }
  }

  function changeLayout(nextLayout: LocalWorkspaceLayout) {
    if (opening.current) return;
    setError('');
    const nextCount = localPaneCount(nextLayout);
    const next = [
      ...panes.filter(Boolean),
      ...sessions.filter((session) => !panes.includes(session.id)).map((session) => session.id),
    ].slice(0, nextCount);
    if (!next.includes(active) && next.length) next[next.length - 1] = active;
    setLayout(nextLayout);
    setColumns(equalPaneBoundaries(localWorkspaceLayouts[nextLayout].columns));
    setRows(equalPaneBoundaries(localWorkspaceLayouts[nextLayout].rows));
    setMaximized(false);
    setPanes(next);
  }

  async function splitTerminal(direction: 'Right' | 'Down') {
    if (opening.current) return;
    const plan = localSplitPlan(layout, panes, active, direction);
    if (!plan) return;
    opening.current = true;
    setBusy(true);
    setError('');
    try {
      const session = await createSession(current.kind, current);
      if (!session) return;
      plan.panes[plan.position] = session.id;
      setLayout(plan.layout);
      setColumns(equalPaneBoundaries(localWorkspaceLayouts[plan.layout].columns));
      setRows(equalPaneBoundaries(localWorkspaceLayouts[plan.layout].rows));
      setMaximized(false);
      setPanes(plan.panes);
    } catch (error) {
      if (!disposed.current) setError(error);
    } finally {
      opening.current = false;
      if (!disposed.current) setBusy(false);
    }
  }

  function remove(terminal: string) {
    const remaining = latest.current.filter((session) => session.id !== terminal);
    latest.current = remaining;
    setSessions(remaining);
    setClosing('');
    if (!remaining.length) {
      callbacks.current.onEmpty();
      return;
    }
    const next = panes.filter((value) => value && value !== terminal);
    const replacement = remaining.find((session) => !next.includes(session.id));
    if (replacement && next.length < count) next.push(replacement.id);
    setPanes(next);
    if (active === terminal) select(next[0] ?? remaining[0].id);
    callbacks.current.onStateChange();
  }

  function closeTerminal(terminal = active) {
    if (opening.current) return;
    const session = latest.current.find((value) => value.id === terminal);
    if (!session) return;
    if (session.terminal.current?.ended()) remove(terminal);
    else setClosing(terminal);
  }

  function exchange(first: string, second: string) {
    if (opening.current || first === second) return;
    setPanes((previous) =>
      previous.map((terminal) =>
        terminal === first ? second : terminal === second ? first : terminal,
      ),
    );
  }

  function moveFocus(direction: string) {
    const index = panes.indexOf(active);
    const target = localPaneNeighbor(layout, index, direction);
    if (panes[target]) select(panes[target]);
  }

  const closingSession = sessions.find((session) => session.id === closing);
  return {
    id,
    shells,
    visible,
    fontSize,
    onSnippets,
    sessions,
    setSessions,
    latest,
    callbacks,
    panes,
    setPanes,
    active,
    layout,
    columns,
    setColumns,
    rows,
    setRows,
    maximized,
    setMaximized,
    busy,
    error,
    setError,
    closing,
    setClosing,
    toolbar,
    setToolbar,
    grid,
    tabs,
    size,
    drag,
    dropTarget,
    setDropTarget,
    count,
    dimensions,
    current,
    sessionLabels,
    restoreTerminalFocus,
    showSession,
    select,
    attention,
    openTerminal,
    changeLayout,
    splitTerminal,
    remove,
    closeTerminal,
    exchange,
    moveFocus,
    closingSession,
  };
}
