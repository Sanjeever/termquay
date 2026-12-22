import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { Events } from '@wailsio/runtime';
import {
  ListCommandTasks,
  SaveCommandTask,
  StartCommandRun,
  GetCommandRun,
  ContinueCommandRun,
  CancelCommandRun,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  CommandStep,
  CommandTask,
  CommandRunItem,
  CommandRunRecord,
  CommandRunSummary,
  Snippet,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import type { Group } from '../../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import { type CommandTarget } from './CommandTargets';
import planCommandRun, {
  emptyTask,
  isInspection,
  matchFailedTargets,
  type TaskDraft,
} from './commandDraft';

type Section = 'execute' | 'inspect' | 'history';
export type CommandTasksRequest = {
  /** Distinguishes repeated requests for the same view. */
  id: number;
  /** Operation or history view to reveal. */
  section: Section;
  /** Preselected live workspaces. */
  targets?: string[];
  /** Saved task template, never a historical execution. */
  task?: string;
  /** Execution selected in the task center. */
  run?: string;
};

export type CommandTasksWorkspaceProps = {
  open: boolean;
  request?: CommandTasksRequest;
  targets: CommandTarget[];
  groups?: Group[];
  snippets: Snippet[];
  snippetError: string;
  runs: CommandRunSummary[];
  historyError: string;
  onConnectTargets(
    targets: CommandTarget[],
  ): Promise<{ connected: { before: string; target: CommandTarget }[]; failures: string[] }>;
  onRun(value: CommandRunSummary): void;
  onRefresh(): void;
  onNewConnection(): void;
};
export default function useCommandTasks({
  open,
  request,
  targets,
  groups,
  snippets,
  snippetError,
  runs,
  historyError,
  onConnectTargets,
  onRun,
  onRefresh,
  onNewConnection,
}: CommandTasksWorkspaceProps) {
  useTranslation();
  const [section, setSection] = useState<Section>('execute');
  const [tasks, setTasks] = useState<CommandTask[]>([]);
  const [task, setTask] = useState<TaskDraft>(() => emptyTask());
  const [baseline, setBaseline] = useState(() => JSON.stringify(emptyTask()));
  const [selected, setSelected] = useState(new Set<string>());
  const [parameters, setParameters] = useState<Record<string, string>>({});
  const [baselineTarget, setBaselineTarget] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useMessageState('');
  const [connectionFailures, setConnectionFailures] = useState<string[]>([]);
  const [discard, setDiscard] = useState<{
    task: CommandTask;
    section: Section;
    selection?: string[];
  }>();
  const [savingTask, setSavingTask] = useState(false);
  const [taskName, setTaskName] = useState('');
  const [deletingTask, setDeletingTask] = useState(false);
  const [runID, setRunID] = useState('');
  const [record, setRecord] = useState<CommandRunRecord>();
  const [results, setResults] = useState<CommandRunItem[]>([]);
  const [loadingRecord, setLoadingRecord] = useState(false);
  const [savingHistory, setSavingHistory] = useState(false);
  const [deletingHistory, setDeletingHistory] = useState(false);
  const [comparingRuns, setComparingRuns] = useState(false);
  const handled = useRef(0);
  const starting = useRef(false);
  const mounted = useRef(true);
  const dirty = JSON.stringify(task) !== baseline;
  const inspecting = section === 'inspect';
  const summary =
    runs.find((item) => item.id === runID) ||
    (record?.summary.id === runID ? record.summary : undefined);
  const activeRun = !!summary && !summary.finished_at;
  const waiting = summary?.state_code === 'awaiting_confirmation';
  const { names, expanded, needsBaseline, chosen, disconnected, invalid, runReason } =
    planCommandRun({ targets, task, selected, parameters, baselineTarget, loading, inspecting });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    let ended = false;
    setLoading(true);
    const pending = ListCommandTasks();
    pending
      .then((values) => {
        if (!ended) setTasks(values || []);
      })
      .catch((e) => {
        if (!ended) setError(e);
      })
      .finally(() => {
        if (!ended) setLoading(false);
      });
    return () => {
      ended = true;
      pending.cancel();
    };
  }, [open, setError]);
  /* oxlint-disable react/exhaustive-deps -- Handle each explicit navigation request once after loading; later task edits must not replay it. */
  useEffect(() => {
    if (!open || loading || !request || handled.current === request.id) return;
    handled.current = request.id;
    if (request.section === 'history') {
      setSection('history');
      setError('');
      setRunID(
        (
          runs.find((item) => item.id === request.run) ||
          runs.find((item) => item.state_code === 'awaiting_confirmation') ||
          runs.find((item) => !item.finished_at) ||
          runs[0]
        )?.id || '',
      );
    } else if (request.task) {
      const value = tasks.find((item) => item.id === request.task);
      if (value) requestChoose(value, isInspection(value) ? 'inspect' : 'execute', request.targets);
      else setError(uiMessage('terminal:taskReferenceNoLongerValidEditThePlaybook'));
    } else if (isInspection(task) !== (request.section === 'inspect'))
      requestChoose(emptyTask(request.section === 'inspect'), request.section, request.targets);
    else {
      setSection(request.section);
      if (request.targets) setSelected(new Set(request.targets));
    }
  }, [open, loading, request, setError]);
  /* oxlint-enable react/exhaustive-deps */
  useEffect(() => {
    if (section === 'history' && !runs.some((item) => item.id === runID))
      setRunID(
        (
          runs.find((item) => item.state_code === 'awaiting_confirmation') ||
          runs.find((item) => !item.finished_at) ||
          runs[0]
        )?.id || '',
      );
  }, [runs, section, runID]);
  const finishedAt = summary?.finished_at;
  /* oxlint-disable react/exhaustive-deps -- Run identity and completion own the subscription; incoming cached record updates must not restart it. */
  useEffect(() => {
    setRecord((previous) =>
      open && section === 'history' && previous?.summary.id === runID ? previous : undefined,
    );
    setResults((previous) =>
      open && section === 'history' && record?.summary.id === runID ? previous : [],
    );
    setLoadingRecord(false);
    if (!open || section !== 'history' || !runID) return;
    let ended = false;
    setLoadingRecord(true);
    const updates = new Map<string, CommandRunItem>();
    const keyOf = (item: CommandRunItem) => `${item.target.id}:${item.index}`;
    const off = Events.On('command-run:item', (event) => {
      const value = event.data as { id: string; item: CommandRunItem };
      if (ended || value.id !== runID) return;
      const key = keyOf(value.item);
      updates.set(key, value.item);
      setResults((previous) =>
        previous.map((item) =>
          keyOf(item) === key && item.revision < value.item.revision ? value.item : item,
        ),
      );
    });
    const pending = GetCommandRun(runID);
    pending
      .then((value) => {
        if (ended) return;
        setRecord(value);
        setResults(
          (value.results || []).map((item) => {
            const update = updates.get(keyOf(item));
            return update && update.revision > item.revision ? update : item;
          }),
        );
      })
      .catch((e) => {
        if (!ended) setError(e);
      })
      .finally(() => {
        if (!ended) setLoadingRecord(false);
      });
    return () => {
      ended = true;
      off();
      pending.cancel();
    };
  }, [open, section, runID, finishedAt, setError]);
  /* oxlint-enable react/exhaustive-deps */

  function choose(value: CommandTask, next: Section, selection?: string[]) {
    if (!value.steps?.length) {
      setError(uiMessage('terminal:taskHasNoSteps'));
      return;
    }
    const draft = { ...value, steps: value.steps };
    setTask(draft);
    setBaseline(JSON.stringify(value.id || !value.name ? draft : emptyTask(next === 'inspect')));
    setParameters({});
    setBaselineTarget('');
    setConnectionFailures([]);
    setError('');
    setSection(next);
    if (selection) setSelected(new Set(selection));
  }
  function requestChoose(value: CommandTask, next: Section, selection?: string[]) {
    if (dirty) setDiscard({ task: value, section: next, selection });
    else choose(value, next, selection);
  }
  function switchSection(next: Section) {
    if (submitting) return;
    setError('');
    if (next === 'history') {
      setSection(next);
      return;
    }
    if (isInspection(task) !== (next === 'inspect'))
      requestChoose(emptyTask(next === 'inspect'), next);
    else setSection(next);
  }
  function updateStep(index: number, patch: Partial<CommandStep>) {
    setTask((previous) => ({
      ...previous,
      steps: previous.steps.map((step, i) => (i === index ? { ...step, ...patch } : step)),
    }));
  }
  async function connectTargets(values = disconnected) {
    if (submitting || !values.length) return;
    if (values.length > 64) {
      setError(uiMessage('terminal:connectUpTo64HostsAtATime'));
      return;
    }
    setSubmitting(true);
    setError('');
    setConnectionFailures([]);
    try {
      const value = await onConnectTargets(values);
      if (mounted.current) {
        setSelected((previous) => {
          const next = new Set(previous);
          for (const item of value.connected) {
            next.delete(item.before);
            next.add(item.target.id);
          }
          return next;
        });
        setConnectionFailures(value.failures);
      }
    } catch (e) {
      if (mounted.current) setError(e);
    } finally {
      if (mounted.current) setSubmitting(false);
    }
  }
  async function saveTask() {
    if (submitting || invalid || !taskName.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const value = await SaveCommandTask({ ...task, name: taskName.trim() });
      if (mounted.current && value.steps?.length) {
        setTasks((previous) => [...previous.filter((item) => item.id !== value.id), value]);
        setTask({ ...value, steps: value.steps });
        setBaseline(JSON.stringify(value));
        setSavingTask(false);
      }
    } catch (e) {
      if (mounted.current) setError(e);
    } finally {
      if (mounted.current) setSubmitting(false);
    }
  }
  async function run() {
    if (starting.current || submitting || runReason) return;
    starting.current = true;
    setSubmitting(true);
    setError('');
    try {
      const value = await StartCommandRun(
        {
          ...task,
          name: task.name || translate('terminal:temporaryRun'),
          steps: expanded.map((step) => ({
            name: step.name,
            script: step.script,
            timeout_seconds: step.timeout_seconds,
            check: step.check,
          })),
        },
        chosen.map(({ id, name, address, connection }) => ({
          id,
          name,
          address,
          connection_id: connection?.id,
        })),
        baselineTarget,
      );
      onRun(value);
      if (mounted.current) {
        setRunID(value.id);
        setSection('history');
      }
    } catch (e) {
      if (mounted.current) setError(e);
    } finally {
      starting.current = false;
      if (mounted.current) setSubmitting(false);
    }
  }
  async function controlRun(continueRun = false) {
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      if (continueRun) await ContinueCommandRun(runID);
      else await CancelCommandRun(runID);
    } catch (e) {
      setError(e);
    } finally {
      setSubmitting(false);
    }
  }
  function prepareAgain(failedOnly = false) {
    if (!record) return;
    const { selection, missing } = matchFailedTargets(failedOnly ? results : [], targets);
    if (failedOnly) {
      if (missing.length) {
        setError(
          uiMessage('terminal:cannotUniquelyMatchTheOriginalDestinationReviewConnection', {
            value1: missing.join('、'),
          }),
        );
        return;
      }
      if (!selection.length) {
        setError(uiMessage('terminal:noFailedHostsAvailableToRerun'));
        return;
      }
    }
    requestChoose(
      { ...record.task, id: '' },
      isInspection(record.task) ? 'inspect' : 'execute',
      selection,
    );
  }

  return {
    section,
    submitting,
    switchSection,
    runs,
    error,
    snippetError,
    setError,
    targets,
    groups,
    selected,
    setSelected,
    onNewConnection,
    disconnected,
    connectTargets,
    connectionFailures,
    runReason,
    task,
    inspecting,
    loading,
    invalid,
    dirty,
    setTaskName,
    setSavingTask,
    run,
    commandHistory: {
      runs,
      historyError,
      onRefresh,
      submitting,
      setError,
      runID,
      setRunID,
      record,
      results,
      loadingRecord,
      setSavingHistory,
      setDeletingHistory,
      comparingRuns,
      setComparingRuns,
      summary,
      activeRun,
      waiting,
      switchSection,
      controlRun,
      prepareAgain,
    },
    commandTaskEditor: {
      targets,
      snippets,
      section,
      tasks,
      task,
      setTask,
      parameters,
      setParameters,
      baselineTarget,
      setBaselineTarget,
      loading,
      submitting,
      setDeletingTask,
      dirty,
      inspecting,
      names,
      expanded,
      needsBaseline,
      requestChoose,
      updateStep,
    },
    commandTaskDialogs: {
      open,
      onRun,
      section,
      setTasks,
      task,
      submitting,
      setSubmitting,
      error,
      setError,
      discard,
      setDiscard,
      savingTask,
      setSavingTask,
      taskName,
      setTaskName,
      deletingTask,
      setDeletingTask,
      runID,
      setRunID,
      savingHistory,
      setSavingHistory,
      deletingHistory,
      setDeletingHistory,
      inspecting,
      summary,
      invalid,
      choose,
      saveTask,
    },
  };
}
export type CommandTasksViews = ReturnType<typeof useCommandTasks>;
