import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import type useTransfers from './useTransfers';
import { useEffect, useMemo, useState } from 'react';
import { GetTransferRate } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { groupTransfers } from './transferFormat';

export default function useTransferPanel({
  tasks,
  reveal,
  height,
  onHeight,
  onClose,
  onLocate,
  workspaces,
}: {
  tasks: ReturnType<typeof useTransfers>;
  reveal: string;
  height: number;
  onHeight(value: number): void;
  onClose(): void;
  onLocate(workspace: string, directory: string): void;
  workspaces: { id: string; name: string; target: string }[];
}) {
  useTranslation();
  const [retry, setRetry] = useState('');
  const [newName, setNewName] = useState('');
  const [overwrite, setOverwrite] = useState(false);
  const [filter, setFilter] = useState('all');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set());
  const groups = useMemo(() => groupTransfers(tasks.items), [tasks.items]);
  const [retryBusy, setRetryBusy] = useState(false);
  /* oxlint-disable react/exhaustive-deps -- Only an explicit reveal resets the user filter and expands its group; progress updates must preserve navigation. */
  useEffect(() => {
    setFilter('all');
    const group = groups.find((group) => group.items.some((task) => task.id === reveal));
    const task = group?.items.find((task) => task.id === reveal);
    if (group && task && !['running', 'queued', 'failed'].includes(task.state))
      setExpandedGroups((previous) => new Set([...previous, group.id]));
    const frame = requestAnimationFrame(() =>
      document
        .querySelector(`[data-transfer-id="${CSS.escape(reveal)}"]`)
        ?.scrollIntoView({ block: 'nearest' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [reveal]);
  /* oxlint-enable react/exhaustive-deps */
  const [rate, setRate] = useState(0);
  const [rateError, setRateError] = useMessageState('');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [resume, setResume] = useState('');
  const [resumeWorkspace, setResumeWorkspace] = useState('');
  const [resumeBusy, setResumeBusy] = useState(false);
  const [resumeAction, setResumeAction] = useState<'resume' | 'cleanup'>('resume');
  const [clearing, setClearing] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);
  const [removing, setRemoving] = useState('');
  const [cancelling, setCancelling] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const cancelTask = tasks.items.find((task) => task.id === cancelling);
  async function clearRecords() {
    if (clearBusy) return;
    setClearBusy(true);
    try {
      if (await (removing ? tasks.clear(removing) : tasks.clearFinished())) {
        setClearing(false);
        setRemoving('');
      }
    } finally {
      setClearBusy(false);
    }
  }
  const resumeTask = tasks.items.find((task) => task.id === resume);
  const resumeTargets = workspaces.filter((workspace) => workspace.target === resumeTask?.target);
  useEffect(() => {
    GetTransferRate()
      .then(setRate)
      .catch((e) => setRateError(e));
  }, [setRateError]);
  const hasMatchingTasks = tasks.items.some((t) => filter === 'all' || t.state === filter);
  const ended = tasks.items.filter((t) =>
    ['done', 'cancelled', 'failed', 'skipped'].includes(t.state),
  );
  const retained = ended.filter((task) => task.resumable || task.cleanup_required);
  const removalTasks = removing ? retained.filter((task) => task.id === removing) : retained;
  return {
    tasks,
    reveal,
    height,
    onHeight,
    onClose,
    onLocate,
    workspaces,
    retry,
    setRetry,
    newName,
    setNewName,
    overwrite,
    setOverwrite,
    filter,
    setFilter,
    expandedGroups,
    setExpandedGroups,
    groups,
    retryBusy,
    setRetryBusy,
    rate,
    setRate,
    rateError,
    setRateError,
    optionsOpen,
    setOptionsOpen,
    resume,
    setResume,
    resumeWorkspace,
    setResumeWorkspace,
    resumeBusy,
    setResumeBusy,
    resumeAction,
    setResumeAction,
    clearing,
    setClearing,
    clearBusy,
    removing,
    setRemoving,
    cancelling,
    setCancelling,
    cancelBusy,
    setCancelBusy,
    cancelTask,
    clearRecords,
    resumeTask,
    resumeTargets,
    hasMatchingTasks,
    ended,
    retained,
    removalTasks,
  };
}
