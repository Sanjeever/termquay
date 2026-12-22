import { t as translate } from '../../i18n/index.ts';
import type {
  CommandRunItem,
  CommandStep,
  CommandTask,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import { expandSnippet, snippetParameters } from '../../lib/snippets';
import { type CommandTarget } from './CommandTargets';

export type TaskDraft = CommandTask & { steps: CommandStep[] };
export const emptyTask = (inspect = false): TaskDraft => ({
  id: '',
  name: '',
  steps: [
    {
      name: inspect ? translate('terminal:check1') : translate('terminal:step1'),
      script: '',
      timeout_seconds: 60,
      ...(inspect ? { check: { kind: 'exit', expected: '0' } } : {}),
    },
  ],
  stop_on_failure: true,
});
export const isInspection = (task: CommandTask) => !!task.steps?.some((step) => step.check);

export function matchFailedTargets(
  results: Pick<CommandRunItem, 'target' | 'state_code'>[],
  targets: CommandTarget[],
) {
  const failed = new Map(
    results
      .filter((item) =>
        ['failed', 'nonzero_exit', 'check_failed', 'indeterminate', 'cancel_requested'].includes(
          item.state_code,
        ),
      )
      .map((item) => [item.target.id, item.target]),
  );
  const selection: string[] = [];
  const missing: string[] = [];
  for (const old of failed.values()) {
    const candidates = targets.filter(
      (target) =>
        target.address === old.address &&
        (!old.connection_id || target.connection?.id === old.connection_id),
    );
    if (candidates.length === 1) selection.push(candidates[0].id);
    else missing.push(old.name);
  }
  return { selection, missing };
}

export default function planCommandRun({
  targets,
  task,
  selected,
  parameters,
  baselineTarget,
  loading,
  inspecting,
}: {
  targets: CommandTarget[];
  task: TaskDraft;
  selected: Set<string>;
  parameters: Record<string, string>;
  baselineTarget: string;
  loading: boolean;
  inspecting: boolean;
}) {
  const names = [
    ...new Set(
      task.steps.flatMap((step) =>
        snippetParameters(step.check?.kind === 'file' ? step.check.file_path || '' : step.script),
      ),
    ),
  ];
  const expanded = task.steps.map((step) => {
    const script = expandSnippet(step.script, parameters),
      file = expandSnippet(step.check?.file_path || '', parameters);
    return {
      ...step,
      script: script.text,
      error: script.error || file.error,
      check: step.check ? { ...step.check, file_path: file.text } : undefined,
    };
  });
  const needsBaseline = task.steps.some((step) => step.check?.kind === 'file');
  const stepError =
    task.steps
      .map((step, index) => {
        const prefix =
          task.steps.length > 1
            ? `${inspecting ? translate('terminal:check') : translate('terminal:step')} ${index + 1}：`
            : '';
        if (!step.name.trim()) return translate('terminal:enterAName', { value1: prefix });
        if (
          step.check?.kind === 'file' ? !step.check.file_path?.startsWith('/') : !step.script.trim()
        )
          return `${prefix}${step.check?.kind === 'file' ? translate('terminal:enterAnAbsoluteRemoteFilePath') : translate('terminal:enterACommand')}`;
        if (step.check && step.check.kind !== 'file' && !step.check.expected)
          return translate('terminal:enterTheExpectedValueForThePassCondition', { value1: prefix });
        if (
          !Number.isInteger(step.timeout_seconds) ||
          step.timeout_seconds < 1 ||
          step.timeout_seconds > 600
        )
          return translate('terminal:timeoutMustBeFrom1To600Seconds', { value1: prefix });
        return '';
      })
      .find(Boolean) || '';
  const strategyError =
    !Number.isInteger(task.concurrency ?? 3) ||
    (task.concurrency ?? 3) < 1 ||
    (task.concurrency ?? 3) > 3
      ? translate('terminal:hostConcurrencyMustBeFrom1To3')
      : !Number.isInteger(task.batch_size ?? 0) ||
          (task.batch_size ?? 0) < 0 ||
          (task.batch_size ?? 0) > 64
        ? translate('terminal:batchSizeMustBeFrom1To64')
        : '';
  const expansionError = expanded.find(
    (step) => step.error || new TextEncoder().encode(step.script).length > 32768,
  );
  const chosen = targets.filter((target) => selected.has(target.id));
  const disconnected = chosen.filter((target) => target.disconnected);
  const unavailable = chosen.length !== selected.size;
  const invalid = !!stepError || !!strategyError;
  const runReason = loading
    ? translate('terminal:readingTasks')
    : !selected.size
      ? translate('terminal:selectDestinationHosts')
      : selected.size > 64
        ? translate('terminal:selectUpTo64HostsPerRun')
        : unavailable
          ? translate('terminal:someSelectedHostsAreNoLongerValidClear')
          : disconnected.length
            ? translate('terminal:connectTheSelectedDisconnectedHostsFirst', {
                value1: disconnected.length,
              })
            : stepError ||
              strategyError ||
              expansionError?.error ||
              (expansionError ? translate('terminal:expandedCommandExceeds32KiB') : '') ||
              (needsBaseline &&
              !targets.some((target) => target.id === baselineTarget && !target.disconnected)
                ? translate('terminal:selectAConnectedBaselineHost')
                : '');
  return { names, expanded, needsBaseline, chosen, disconnected, invalid, runReason };
}
