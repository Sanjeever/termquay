import type useLocalWorkspace from './useLocalWorkspace';

import { t } from '../../i18n';
import Icon from '../../components/Icon';
import ResizeHandle from '../../components/layout/ResizeHandle';
import TerminalView from './TerminalView';
import { programAttention } from './commandAttention';
import { commandAttentionLabels } from './commandAttention';
import { localDirectoryName, localDirectoryReport } from './localTerminal';
import { equalPaneBoundaries, localGridTracks, localPaneNeighbor } from './localWorkspaceLayout';

export default function LocalTerminalGrid({
  workspace,
}: {
  workspace: ReturnType<typeof useLocalWorkspace>;
}) {
  const {
    id,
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
    busy,
    toolbar,
    grid,
    size,
    drag,
    dropTarget,
    setDropTarget,
    count,
    dimensions,
    current,
    select,
    attention,
    openTerminal,
    closeTerminal,
    exchange,
  } = workspace;

  return (
    <>
      <div
        ref={grid}
        className="local-terminal-grid"
        style={{
          gridTemplateColumns: maximized ? 'minmax(0,1fr)' : localGridTracks(columns),
          gridTemplateRows: maximized ? 'minmax(0,1fr)' : localGridTracks(rows),
        }}
      >
        {sessions.map((session) => {
          const index = panes.indexOf(session.id);
          const shown = index >= 0 && (!maximized || session.id === active);
          return (
            <section
              key={session.id}
              data-terminal-id={session.id}
              className={`local-terminal-pane ${active === session.id ? 'focused-pane' : ''} ${dropTarget === session.id ? 'pane-drop-target' : ''}`}
              aria-label={`${session.shell} · ${session.directory}`}
              hidden={!shown}
              style={{
                gridColumn: maximized ? 1 : (index % dimensions.columns) * 2 + 1,
                gridRow: maximized ? 1 : Math.floor(index / dimensions.columns) * 2 + 1,
              }}
              onFocusCapture={() => {
                if (active !== session.id) select(session.id, false);
              }}
              onDragOver={(event) => {
                if (!drag.current || drag.current === session.id) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setDropTarget(session.id);
              }}
              onDragLeave={() => setDropTarget('')}
              onDrop={(event) => {
                event.preventDefault();
                if (drag.current) exchange(drag.current, session.id);
                drag.current = '';
                setDropTarget('');
              }}
            >
              {count > 1 && !maximized && (
                <div
                  className="local-terminal-pane-header"
                  onMouseDown={(event) => {
                    if (event.button === 1) event.preventDefault();
                  }}
                  onAuxClick={(event) => {
                    if (event.button !== 1) return;
                    event.preventDefault();
                    event.stopPropagation();
                    if (!busy) closeTerminal(session.id);
                  }}
                >
                  <button
                    className="local-terminal-pane-title"
                    draggable={!busy}
                    aria-label={t('terminal:moveTerminal', {
                      name: session.title || localDirectoryName(session.directory),
                    })}
                    title={session.directory}
                    onClick={() => select(session.id)}
                    onDragStart={(event) => {
                      drag.current = session.id;
                      event.dataTransfer.setData(
                        'application/x-termquay-terminal-pane',
                        `${id}:${session.id}`,
                      );
                      event.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragEnd={() => {
                      drag.current = '';
                      setDropTarget('');
                    }}
                    onKeyDown={(event) => {
                      if (!event.key.startsWith('Arrow')) return;
                      const target = panes[localPaneNeighbor(layout, index, event.key.slice(5))];
                      if (!target || target === session.id) return;
                      event.preventDefault();
                      if (event.shiftKey) exchange(session.id, target);
                      else select(target);
                    }}
                  >
                    <Icon name="terminal" width="13" />
                    <span>{session.title || localDirectoryName(session.directory)}</span>
                    {session.program && (
                      <span
                        className={`terminal-program-state ${session.attention ?? ''}`}
                        title={[session.program.app, session.program.title, session.program.message]
                          .filter(Boolean)
                          .join(' · ')}
                      >
                        {commandAttentionLabels[programAttention(session.program)!]}
                        {session.program.progress !== undefined
                          ? ` ${session.program.progress}%`
                          : ''}
                      </span>
                    )}
                    {session.attention && !session.program && (
                      <span
                        className={`terminal-attention ${session.attention}`}
                        aria-label={commandAttentionLabels[session.attention]}
                        title={commandAttentionLabels[session.attention]}
                      />
                    )}
                    {session.ended && <span>{t('terminal:sessionExited')}</span>}
                  </button>
                  <button
                    className="icon-button"
                    aria-label={t('terminal:closePane', {
                      name: session.title || localDirectoryName(session.directory),
                    })}
                    disabled={busy}
                    onClick={() => closeTerminal(session.id)}
                  >
                    <Icon name="close" width="12" />
                  </button>
                </div>
              )}
              <TerminalView
                local
                localContext={{ hostname: session.hostname, kind: session.kind }}
                id={session.id}
                workspace={session.id}
                ref={session.terminal}
                visible={visible && shown}
                focusOnShow={active === session.id}
                fontSize={fontSize}
                toolbarHost={toolbar}
                showTools={active === session.id}
                onSnippets={onSnippets}
                onTitle={(title) => {
                  if (latest.current.find((value) => value.id === session.id)?.title === title)
                    return;
                  latest.current = latest.current.map((value) =>
                    value.id === session.id ? { ...value, title } : value,
                  );
                  setSessions(latest.current);
                }}
                onDirectory={(path, host) => {
                  const directory = localDirectoryReport(
                    path,
                    host,
                    session.hostname,
                    session.kind,
                  );
                  if (!directory || directory === session.directory) return;
                  const next = { ...session, directory };
                  latest.current = latest.current.map((value) =>
                    value.id === session.id ? { ...value, directory } : value,
                  );
                  setSessions(latest.current);
                  if (active === session.id) callbacks.current.onSelected(next);
                }}
                onAttention={(value) => attention(session.id, value)}
                onProgramStatus={(value) => {
                  latest.current = latest.current.map((item) =>
                    item.id === session.id ? { ...item, program: value } : item,
                  );
                  setSessions(latest.current);
                }}
                onActivate={() => {
                  if (!panes.includes(session.id))
                    setPanes((previous) =>
                      previous.map((value) => (value === active ? session.id : value)),
                    );
                  select(session.id);
                  callbacks.current.onActivate();
                }}
                onConnectionChange={() => {
                  latest.current = latest.current.map((value) =>
                    value.id === session.id
                      ? { ...value, ended: session.terminal.current?.ended() }
                      : value,
                  );
                  setSessions(latest.current);
                  callbacks.current.onStateChange();
                }}
              />
            </section>
          );
        })}
        {Array.from(
          { length: count },
          (_, index) =>
            !panes[index] &&
            !maximized && (
              <div
                key={`empty-${index}`}
                className="local-terminal-empty"
                style={{
                  gridColumn: (index % dimensions.columns) * 2 + 1,
                  gridRow: Math.floor(index / dimensions.columns) * 2 + 1,
                }}
              >
                <button
                  className="icon-button"
                  aria-label={t('terminal:newTerminalInWorkspace')}
                  disabled={busy}
                  onClick={() => {
                    void openTerminal(current.kind, index);
                  }}
                >
                  <Icon name="plus" />
                </button>
              </div>
            ),
        )}
        {!maximized &&
          columns.map((value, index) => (
            <div
              key={`column-${index}`}
              className="local-pane-separator"
              style={{ gridColumn: (index + 1) * 2, gridRow: '1 / -1' }}
              onDoubleClick={() => setColumns(equalPaneBoundaries(dimensions.columns))}
            >
              <ResizeHandle
                label={t('terminal:columnDivider', { index: index + 1 })}
                value={value}
                min={(columns[index - 1] ?? 0) + 10}
                max={(columns[index + 1] ?? 100) - 10}
                pixelsPerUnit={Math.max(1, size.width / 100)}
                onChange={(next) =>
                  setColumns((previous) =>
                    previous.map((value, position) => (position === index ? next : value)),
                  )
                }
              />
            </div>
          ))}
        {!maximized &&
          rows.map((value, index) => (
            <div
              key={`row-${index}`}
              className="local-pane-separator horizontal"
              style={{ gridColumn: '1 / -1', gridRow: (index + 1) * 2 }}
              onDoubleClick={() => setRows(equalPaneBoundaries(dimensions.rows))}
            >
              <ResizeHandle
                horizontal
                label={t('terminal:rowDivider', { index: index + 1 })}
                value={value}
                min={(rows[index - 1] ?? 0) + 10}
                max={(rows[index + 1] ?? 100) - 10}
                pixelsPerUnit={Math.max(1, size.height / 100)}
                onChange={(next) =>
                  setRows((previous) =>
                    previous.map((value, position) => (position === index ? next : value)),
                  )
                }
              />
            </div>
          ))}
      </div>
    </>
  );
}
