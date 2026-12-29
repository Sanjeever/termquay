import { lazy, Suspense, useState, useRef, useLayoutEffect } from 'react';
import { t } from '../../i18n';
import { Button } from '../../components/ui';
import Icon from '../../components/Icon';
import ErrorNotice from '../../components/ErrorNotice';
import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHFiles from './useSSHFiles';
import type useSSHDocks from './useSSHDocks';
import type useSSHPanes from './useSSHPanes';
import type useSSHTabs from './useSSHTabs';
import type { SSHWorkspaceProps } from './SSHWorkspace';
import { terminalLabel } from './sshPaneTabs';
import { sftpPath } from './remotePath';
import SSHResources from './SSHResources';

const FileSearchDialog = lazy(() => import('./FileSearchDialog'));
const RemoteLogDialog = lazy(() => import('./RemoteLogDialog'));

export default function SSHLeftTools({
  workspace,
  files,
  docks,
  panes,
  tabActions,
  snippets,
}: {
  workspace: ReturnType<typeof useSSHWorkspace>;
  files: ReturnType<typeof useSSHFiles>;
  docks: ReturnType<typeof useSSHDocks>;
  panes: ReturnType<typeof useSSHPanes>;
  tabActions: ReturnType<typeof useSSHTabs>;
  snippets: SSHWorkspaceProps['snippetActions'];
}) {
  const { activeTool, searchVisited, closeLeft, setNarrowPanel } = docks;
  const {
    visible,
    sessionID,
    directory,
    target,
    state,
    terminals,
    restoring,
    creating,
    fileOrder,
  } = workspace;
  const { active, activeTerminal } = panes;
  const [logDraft, setLogDraft] = useState<string>();
  const [logPath, setLogPath] = useState('');
  const [filter, setFilter] = useState('');
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const host = panel.current;
    if (!visible || !host || !activeTool) return;
    host.scrollTop = 0;
    if (activeTool === 'terminal') {
      const current =
        host.querySelector<HTMLButtonElement>('[aria-current=true]') ??
        host.querySelector<HTMLButtonElement>('.sidebar-entry:not(:disabled)');
      current?.focus({ preventScroll: true });
    }
  }, [visible, activeTool]);
  const log = logDraft ?? (fileOrder.includes(active) ? active : '');
  const connected = state === 'connected';
  const titles = {
    connections: t('common:connectionCenter'),
    files: t('files:files'),
    search: t('files:searchRemoteFiles'),
    terminal: t('terminal:workspaceTerminals'),
    logs: t('common:remoteLog'),
    snippets: t('terminal:commandSnippets'),
  };
  const matching =
    activeTool === 'snippets'
      ? snippets?.items.filter((item) =>
          [item.name, item.group].join(' ').toLowerCase().includes(filter.trim().toLowerCase()),
        )
      : [];
  const searchVisible = activeTool === 'search' && visible && connected;
  return (
    <section
      ref={panel}
      className="ssh-left-tools"
      hidden={!visible || !activeTool || activeTool === 'files' || activeTool === 'connections'}
      aria-label={activeTool ? titles[activeTool] : undefined}
      onKeyDown={(event) => {
        if (
          event.key === 'Escape' &&
          !event.nativeEvent.isComposing &&
          !event.defaultPrevented &&
          event.currentTarget.contains(event.target as Node)
        ) {
          event.preventDefault();
          closeLeft();
          requestAnimationFrame(() => panes.focusTab());
        }
      }}
    >
      <header>
        <h2>{activeTool && titles[activeTool]}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label={t('files:close')}
          onClick={() => {
            closeLeft();
            requestAnimationFrame(() => panes.focusTab());
          }}
        >
          <Icon name="close" />
        </button>
      </header>
      {searchVisited && (
        <div hidden={!searchVisible} className="sidebar-search">
          <Suspense fallback={<p role="status">{t('files:loadingSearch')}</p>}>
            <FileSearchDialog
              workspace={sessionID}
              directory={directory}
              searchContent
              dockVisible={searchVisible}
              onClose={closeLeft}
              onOpen={async (match) => {
                if (!match.directory) return files.openTerminalFile(match.path, match.line || 1);
                docks.showFiles();
                workspace.setDirectoryRequest((previous) => ({
                  path: match.path,
                  sequence: (previous?.sequence || 0) + 1,
                  locate: true,
                }));
              }}
            />
          </Suspense>
        </div>
      )}
      {!connected && <p className="muted">{t('common:notConnected')}</p>}
      {activeTool === 'terminal' && (
        <>
          <div className="sidebar-context" title={target}>
            {target}
          </div>
          {terminals.map((id) => (
            <button
              key={id}
              className="sidebar-entry"
              aria-current={active === id ? 'true' : undefined}
              onClick={() => {
                setNarrowPanel(null);
                tabActions.activate(id);
              }}
            >
              <Icon name="terminal" />
              <span>{terminalLabel(workspace, id)}</span>
              {active === id && <Icon name="check" width={14} />}
            </button>
          ))}
          <button
            className="sidebar-entry"
            disabled={!connected || creating || restoring || terminals.length >= 16}
            onClick={() => {
              setNarrowPanel(null);
              void tabActions.newTerminal();
            }}
          >
            <Icon name="plus" />
            {t('common:newTerminal')}
          </button>
          {activeTerminal && workspace.shellFor(active) !== 'cmd' && (
            <button
              className="sidebar-entry"
              disabled={panes.directoryFollowStatus === 'inserted'}
              onClick={() => {
                workspace.setFollowDirectory(true);
                docks.showFiles();
                if (panes.directoryFollowStatus === 'waiting')
                  workspace.terminalHandles.current.get(active)?.action('directoryReporting');
              }}
            >
              <Icon name="files" />
              {panes.directoryFollowStatus === 'ready'
                ? t('files:followTerminalDirectory')
                : t('terminal:enableDirectoryReporting')}
            </button>
          )}
          {connected && visible && (
            <SSHResources
              workspace={workspace}
              tabActions={tabActions}
              active={active}
              showFiles={docks.showFiles}
              showTerminal={() => setNarrowPanel(null)}
            />
          )}
        </>
      )}
      {activeTool === 'logs' && (
        <>
          <div className="sidebar-context" title={target}>
            {target}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setLogPath(sftpPath(log));
            }}
          >
            <label className="form-field">
              {t('common:absoluteLogPath')}
              <input
                autoFocus
                required
                pattern="/.+"
                maxLength={4096}
                value={log}
                onChange={(event) => setLogDraft(event.target.value)}
              />
            </label>
            <Button
              size="sm"
              type="submit"
              color="primary"
              isDisabled={!connected || !sftpPath(log).startsWith('/') || log.length < 2}
            >
              {t('files:open')}
            </Button>
          </form>
          {fileOrder.map((path) => (
            <button
              key={path}
              className="sidebar-entry"
              title={path}
              onClick={() => setLogDraft(path)}
            >
              <Icon name="logs" />
              <span>{path}</span>
            </button>
          ))}
          {logPath && visible && connected && (
            <Suspense fallback={<p>{t('files:loadingLogs')}</p>}>
              <RemoteLogDialog
                workspace={sessionID}
                path={logPath}
                visible
                onClose={() => setLogPath('')}
              />
            </Suspense>
          )}
        </>
      )}
      {activeTool === 'snippets' && snippets && (
        <>
          <input
            type="search"
            autoFocus
            aria-label={t('settings:searchCommandSnippets')}
            placeholder={t('settings:searchCommandSnippets')}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <ErrorNotice message={snippets.error} />
          {!activeTerminal && (
            <button className="sidebar-entry" onClick={() => docks.toggleLeft('terminal')}>
              <Icon name="terminal" />
              {t('files:openAnInteractiveTerminalFirst')}
            </button>
          )}
          {matching?.map((item) => (
            <button
              className="sidebar-entry"
              disabled={!activeTerminal}
              key={item.id}
              onClick={() => snippets.insert(item.id, active)}
            >
              <Icon name="code" />
              <span>{item.name}</span>
              <small>{item.group}</small>
            </button>
          ))}
          {!!filter && !matching?.length && !snippets.error && (
            <p className="muted">{t('common:noMatchingResults')}</p>
          )}
          <button className="sidebar-entry" onClick={snippets.manage}>
            <Icon name="settings" />
            {t('common:manageSnippets')}
          </button>
        </>
      )}
    </section>
  );
}
