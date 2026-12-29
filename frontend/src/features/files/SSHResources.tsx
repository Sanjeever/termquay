import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  GetDirectoryBookmarks,
  ListContainers,
  ListTmuxSessions,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import Icon from '../../components/Icon';
import ErrorNotice from '../../components/ErrorNotice';
import { t } from '../../i18n';
import { useMessageState } from '../../i18n/useMessageState';
import { defaultSocket } from '../docker/socket';
import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHTabs from './useSSHTabs';

type Request<T> = Promise<T[] | null> & { cancel(): void };

function ResourceList<T>({
  title,
  load,
  children,
}: {
  title: string;
  load(): Request<T>;
  children(item: T): ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const [items, setItems] = useState<T[]>();
  const [error, setError] = useMessageState();
  useEffect(() => {
    setItems(undefined);
    setError('');
    if (!open) return;
    let active = true;
    const call = load();
    call.then(
      (values) => {
        if (active) setItems(values || []);
      },
      (reason) => {
        if (active) setError(reason);
      },
    );
    return () => {
      active = false;
      call.cancel();
    };
  }, [load, open, revision, setError]);
  return (
    <section className="ssh-resources">
      <div>
        <button className="sidebar-entry" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name="chevron" width={14} />
          <span>{title}</span>
          {items && <small>{items.length}</small>}
        </button>
        {open && (
          <button
            className="icon-button"
            aria-label={t('docker:refresh') + ' · ' + title}
            onClick={() => setRevision((n) => n + 1)}
          >
            <Icon name="refresh" width={14} />
          </button>
        )}
      </div>
      {open &&
        (error ? (
          <ErrorNotice message={error} />
        ) : items?.length ? (
          items.map(children)
        ) : (
          <p className="muted">{items ? t('files:noResources') : t('files:loading')}</p>
        ))}
    </section>
  );
}

export default function SSHResources({
  workspace,
  tabActions,
  active,
  showFiles,
  showTerminal,
}: {
  workspace: ReturnType<typeof useSSHWorkspace>;
  tabActions: ReturnType<typeof useSSHTabs>;
  active: string;
  showFiles(): void;
  showTerminal(): void;
}) {
  const {
    resources,
    sessionID,
    connectionID,
    terminals,
    tmuxBindings,
    tmuxAttached,
    terminalOwners,
    terminalHandles,
    creating,
    restoring,
  } = workspace;
  const socket = resources?.socket || defaultSocket;
  const sessions = useCallback(() => ListTmuxSessions(sessionID), [sessionID]);
  const containers = useCallback(() => ListContainers(sessionID, socket), [sessionID, socket]);
  const bookmarks = useCallback(() => GetDirectoryBookmarks(connectionID), [connectionID]);
  const [error, setError] = useMessageState();
  async function attach(name: string) {
    const existing = terminals.find(
      (id) =>
        tmuxBindings[id] === name &&
        terminalOwners.current.get(id) === sessionID &&
        tmuxAttached.current.has(id) &&
        !terminalHandles.current.get(id)?.ended(),
    );
    if (existing) {
      showTerminal();
      tabActions.activate(existing);
      return;
    }
    const pending = terminals.find(
      (id) => tmuxBindings[id] === name && !tmuxAttached.current.has(id),
    );
    if (await tabActions.attachTmux(name, pending || active)) showTerminal();
  }
  return (
    <>
      {workspace.remote?.os !== 'windows' && (
        <ResourceList title={t('terminal:tmuxSessions2')} load={sessions}>
          {(item) => (
            <button
              key={item.id}
              className="sidebar-entry"
              disabled={creating || restoring}
              onClick={() => void attach(item.name)}
            >
              <Icon name="terminal" />
              <span>{item.name}</span>
              <small>{item.attached ? t('terminal:attached') : t('terminal:detached')}</small>
            </button>
          )}
        </ResourceList>
      )}
      {resources && (
        <ResourceList title={t('docker:dockerContainers')} load={containers}>
          {(item) => (
            <button
              className="sidebar-entry"
              key={item.id}
              title={item.id}
              onClick={() => resources.openContainer(item.id)}
            >
              <Icon name="container" />
              <span>{item.name}</span>
              <small>{item.state}</small>
            </button>
          )}
        </ResourceList>
      )}
      {connectionID && (
        <ResourceList title={t('files:directoryBookmarks')} load={bookmarks}>
          {(path) => (
            <button
              className="sidebar-entry"
              key={path}
              title={path}
              onClick={() => {
                workspace.setFollowDirectory(false);
                showFiles();
                workspace.setDirectoryRequest((previous) => ({
                  path,
                  sequence: (previous?.sequence || 0) + 1,
                  locate: true,
                }));
              }}
            >
              <Icon name="files" />
              <span>{path}</span>
            </button>
          )}
        </ResourceList>
      )}
      {resources && connectionID && (
        <details className="ssh-resources">
          <summary>{t('files:remoteServices')}</summary>
          <ErrorNotice message={error || resources.serviceError} />
          {resources.services.map((entry) => (
            <button
              className="sidebar-entry"
              key={entry.name}
              title={entry.spec.target_host + ':' + entry.spec.target_port}
              onClick={() => {
                setError('');
                void resources.openService(entry).catch(setError);
              }}
            >
              <Icon name="tunnel" />
              <span>{entry.name}</span>
              <small>{entry.spec.target_port}</small>
            </button>
          ))}
          <button className="sidebar-entry" onClick={resources.manageServices}>
            <Icon name="settings" />
            {t('common:manageRemoteServices')}
          </button>
        </details>
      )}
    </>
  );
}
