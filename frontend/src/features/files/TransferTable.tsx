import type useTransferPanel from './useTransferPanel';

import { eventError, errorMessage } from '../../lib/errors.ts';
import { t as translate } from '../../i18n/index.ts';
import Tooltip from '../../components/Tooltip';
import Icon from '../../components/Icon';
import { bytes, remaining, transferState, transferSummary } from './transferFormat';

export default function TransferTable({ model }: { model: ReturnType<typeof useTransferPanel> }) {
  const {
    tasks,
    reveal,
    onLocate,
    workspaces,
    setRetry,
    setNewName,
    setOverwrite,
    filter,
    expandedGroups,
    setExpandedGroups,
    groups,
    setResume,
    setResumeWorkspace,
    setResumeAction,
    setRemoving,
    setCancelling,
    hasMatchingTasks,
  } = model;

  return (
    <>
      {!hasMatchingTasks ? (
        <p className="sidebar-empty">
          {tasks.items.length ? translate('files:noMatchingTasks') : translate('files:noTransfers')}
        </p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>{translate('files:files')}</th>
              <th className="transfer-target">{translate('files:destinationConnection')}</th>
              <th className="transfer-direction">{translate('files:direction')}</th>
              <th>{translate('files:state')}</th>
              <th>{translate('files:progressSpeed')}</th>
              <th>{translate('files:actions2')}</th>
            </tr>
          </thead>
          {groups.map((group) => {
            const matching = group.items.filter(
              (task) => filter === 'all' || task.state === filter,
            );
            if (!matching.length) return null;
            const expanded = expandedGroups.has(group.id);
            const shown = matching.filter(
              (task) =>
                filter !== 'all' ||
                expanded ||
                ['running', 'queued', 'failed'].includes(task.state) ||
                task.resumable ||
                task.cleanup_required,
            );
            const first = group.items[0];
            return (
              <tbody key={group.id}>
                <tr className="transfer-group">
                  <td colSpan={6}>
                    <div className="transfer-group-heading">
                      <button
                        aria-expanded={expanded}
                        aria-label={translate('files:toggleTransferBatch', {
                          value1: first.target,
                          value2: group.directory,
                        })}
                        onClick={() =>
                          setExpandedGroups((previous) => {
                            const next = new Set(previous);
                            if (expanded) next.delete(group.id);
                            else next.add(group.id);
                            return next;
                          })
                        }
                      >
                        <Icon
                          name="chevron"
                          width="12"
                          style={{ transform: expanded ? 'rotate(90deg)' : undefined }}
                        />
                        <strong>
                          {first.direction === 'upload'
                            ? translate('files:upload')
                            : first.direction === 'copy'
                              ? translate('files:remoteCopy')
                              : translate('files:download')}{' '}
                          · {first.target}
                        </strong>
                        <span className="file-path">{group.directory}</span>
                      </button>
                      <span>{transferSummary(group.items)}</span>
                    </div>
                  </td>
                </tr>
                {shown.map((t) => (
                  <tr
                    key={t.id}
                    data-transfer-id={t.id}
                    data-transfer-state={t.state}
                    className={t.id === reveal ? 'transfer-revealed' : undefined}
                  >
                    <td className="transfer-file">
                      {errorMessage(t.name_message || t.name)}
                      <span className="transfer-compact-target">{t.target}</span>
                      <div className="transfer-route">
                        <span>{t.source_path}</span>
                        <span>→</span>
                        <span>{t.destination_path}</span>
                      </div>
                      <details>
                        <summary>{translate('files:path')}</summary>
                        <p className="file-path">
                          {t.source_path} → {t.destination_path}
                        </p>
                      </details>
                      {errorMessage(eventError(t)) && (
                        <Tooltip content={errorMessage(eventError(t))}>
                          <p
                            className={`transfer-reason ${t.state === 'failed' ? 'error' : 'muted'}`}
                          >
                            {errorMessage(eventError(t))}
                          </p>
                        </Tooltip>
                      )}
                    </td>
                    <Tooltip content={t.target}>
                      <td className="transfer-target">{t.target}</td>
                    </Tooltip>
                    <td className="transfer-direction">
                      {t.direction === 'copy'
                        ? translate('files:remoteCopy')
                        : t.direction === 'upload'
                          ? translate('files:upload')
                          : translate('files:download')}
                    </td>
                    <td
                      className={t.state === 'failed' ? 'error transfer-state' : 'transfer-state'}
                    >
                      {transferState(t)}
                    </td>
                    <td className="transfer-progress">
                      <div>
                        {bytes(t.completed)} / {bytes(t.total)}
                        {t.total > 0 && (
                          <span className="muted">
                            {' '}
                            · {Math.min(100, Math.floor((t.completed / t.total) * 100))}%
                          </span>
                        )}
                      </div>
                      {t.total > 0 && (
                        <progress
                          value={t.completed}
                          max={t.total}
                          aria-label={translate('files:transferProgress', {
                            value1: errorMessage(t.name_message || t.name),
                          })}
                        />
                      )}
                      {t.state === 'running' && (
                        <div className="transfer-metrics">
                          <span>{t.phase === 'copying' ? `${bytes(t.speed)}/s` : '—'}</span>
                          <span>{remaining(t.remaining_seconds)}</span>
                        </div>
                      )}
                    </td>
                    <td>
                      {t.direction === 'upload' && t.destination_path && (
                        <button
                          disabled={!workspaces.some((workspace) => workspace.id === t.workspace)}
                          onClick={() =>
                            onLocate(
                              t.workspace,
                              t.directory
                                ? t.destination_path
                                : t.destination_path.slice(
                                    0,
                                    t.destination_path.lastIndexOf('/'),
                                  ) || '/',
                            )
                          }
                        >
                          {translate('files:locateDirectory')}
                        </button>
                      )}
                      {t.state === 'running' || t.state === 'queued' ? (
                        <button
                          disabled={t.phase === 'cancelling'}
                          onClick={() => setCancelling(t.id)}
                        >
                          {t.phase === 'cancelling'
                            ? translate('files:canceling')
                            : translate('files:cancel')}
                        </button>
                      ) : (
                        <>
                          {t.resumable && (
                            <button
                              onClick={() => {
                                setResumeAction('resume');
                                setResume(t.id);
                                setResumeWorkspace(
                                  workspaces.find((workspace) => workspace.target === t.target)
                                    ?.id || '',
                                );
                              }}
                            >
                              {translate('files:continueFromInterruption')}
                            </button>
                          )}
                          {(t.resumable || t.cleanup_required) && (
                            <button
                              onClick={() => {
                                setResumeAction('cleanup');
                                setResume(t.id);
                                setResumeWorkspace(
                                  workspaces.find((workspace) => workspace.target === t.target)
                                    ?.id || '',
                                );
                              }}
                            >
                              {translate('files:clearStagingFiles')}
                            </button>
                          )}
                          {t.retryable && ['failed', 'cancelled', 'skipped'].includes(t.state) && (
                            <button
                              onClick={() => {
                                setRetry(t.id);
                                setNewName('');
                                setOverwrite(false);
                              }}
                            >
                              {translate('files:retrySaveAs')}
                            </button>
                          )}
                          <button
                            onClick={() =>
                              t.resumable || t.cleanup_required
                                ? setRemoving(t.id)
                                : void tasks.clear(t.id)
                            }
                          >
                            {translate('files:removeRecord')}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            );
          })}
        </table>
      )}
    </>
  );
}
