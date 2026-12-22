import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Archive, ArrowLeftRight, ChevronRight, ListChecks, SquareTerminal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { currentLocale, t } from '../../i18n';
import { statusLabel } from '../../i18n/status';
import { errorMessage, eventError } from '../../lib/errors';
import type useAutomaticBackup from '../../features/settings/useAutomaticBackup';
import type useCommandRuns from '../../features/terminal/useCommandRuns';
import type useTransfers from '../../features/files/useTransfers';
import { bytes } from '../../features/files/transferFormat';
import Tooltip from '../Tooltip';

type TaskCenterProps = {
  /** Current transfer progress across workspaces. */
  transfers: Pick<
    ReturnType<typeof useTransfers>,
    'running' | 'waiting' | 'failed' | 'speed' | 'summary' | 'error'
  >;
  /** Runs include both commands and inspections. */
  runs: Pick<ReturnType<typeof useCommandRuns>, 'items' | 'active' | 'waiting' | 'error'>;
  /** State from the existing automatic backup subscription. */
  backup: Pick<ReturnType<typeof useAutomaticBackup>, 'status' | 'error'>;
  /** Whether the active view's transfer panel is expanded. */
  expanded: boolean;
  onTransfers(open: boolean): void;
  onHistory(run?: string): void;
  onBackup(): void;
};

function backupSummary({ status, error }: TaskCenterProps['backup']) {
  if (error) return error;
  if (!status) return t('settings:loading');
  if (status.running) return t('settings:backingUp');
  if (status.pending) return t('settings:waitingForBackup');
  if (eventError(status)) return errorMessage(eventError(status));
  if (!status.enabled) return t('settings:paused');
  if (status.last_success)
    return t('settings:lastSuccess', {
      value1: new Date(status.last_success).toLocaleString(currentLocale()),
    });
  return t('settings:noSuccessfulBackupsYet');
}

export default function TaskCenter({
  transfers,
  runs,
  backup,
  expanded,
  onTransfers,
  onHistory,
  onBackup,
}: TaskCenterProps) {
  useTranslation();
  const [open, setOpen] = useState(false);
  const transferError = !!(transfers.failed || transfers.error);
  const backupError = !!(backup.error || eventError(backup.status));
  const active =
    transfers.running +
    transfers.waiting +
    runs.active +
    Number(!!(backup.status?.running || backup.status?.pending));
  const failure = transferError || backupError || !!runs.error;
  const center = t('common:taskCenter');
  const summary = transfers.error || transfers.summary || t('files:noTransfers');
  return (
    <>
      {(expanded || transfers.running > 0 || transfers.waiting > 0 || transferError) && (
        <Tooltip content={summary}>
          <button
            className={transferError ? 'error' : ''}
            aria-expanded={expanded}
            onClick={() => onTransfers(!expanded)}
          >
            <ArrowLeftRight size={14} aria-hidden />
            {transfers.running
              ? t('common:transfersActive', { value1: transfers.running })
              : t('common:transfers')}
            {transfers.running > 0 && <span>· {bytes(transfers.speed)}/s</span>}
            {transfers.waiting > 0 && t('common:waiting', { value1: transfers.waiting })}
            {transfers.failed > 0 && t('common:failed', { value1: transfers.failed })}
            {transfers.error && t('common:loadFailed')}
          </button>
        </Tooltip>
      )}
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger className={failure ? 'error' : ''}>
          <ListChecks size={15} aria-hidden />
          {center}
          {runs.waiting > 0 ? (
            <span className="task-center__waiting">
              {t('common:awaitingApproval', { count: runs.waiting })}
            </span>
          ) : (
            active > 0 && <span>{active}</span>
          )}
          {failure && <span aria-label={t('common:taskError')}>!</span>}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="app-popover task-center"
            aria-label={center}
            side="top"
            align="end"
            sideOffset={6}
            collisionPadding={10}
          >
            <Popover.Close asChild>
              <button onClick={() => onTransfers(true)}>
                <ArrowLeftRight size={16} aria-hidden />
                <span>
                  {t('common:transfers')}
                  <small className={transferError ? 'error' : ''}>{summary}</small>
                </span>
                <ChevronRight size={14} aria-hidden />
              </button>
            </Popover.Close>
            <Popover.Close asChild>
              <button onClick={() => onHistory()}>
                <SquareTerminal size={16} aria-hidden />
                <span>
                  {t('common:multiHostOperations2')}
                  <small className={runs.error ? 'error' : ''}>
                    {runs.error ||
                      (runs.active
                        ? t('common:tasksRunning', { value1: runs.active })
                        : runs.items.length
                          ? t('common:taskHistory')
                          : t('terminal:noRunHistory'))}
                  </small>
                </span>
                <ChevronRight size={14} aria-hidden />
              </button>
            </Popover.Close>
            {runs.items.map((run) => (
              <Popover.Close asChild key={run.id}>
                <button className="task-center__run" onClick={() => onHistory(run.id)}>
                  <span>{run.name}</span>
                  <small data-state={run.state_code}>
                    {statusLabel(run.state_code, run.state)} · {run.completed}/{run.total}
                  </small>
                </button>
              </Popover.Close>
            ))}
            <Popover.Close asChild>
              <button onClick={onBackup}>
                <Archive size={16} aria-hidden />
                <span>
                  {t('settings:automaticBackup')}
                  <small className={backupError ? 'error' : ''}>{backupSummary(backup)}</small>
                </span>
                <ChevronRight size={14} aria-hidden />
              </button>
            </Popover.Close>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </>
  );
}
