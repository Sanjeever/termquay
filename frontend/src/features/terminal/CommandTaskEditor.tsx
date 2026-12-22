import { t as translate } from '../../i18n/index.ts';
import { Button } from '../../components/ui';
import SelectControl from '../../components/SelectControl';
import type { CommandStep } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import CommandCheckEditor from './CommandCheckEditor';
import type { CommandTasksViews } from './useCommandTasks';
import { emptyTask, isInspection } from './commandDraft';
const examples: { id: string; name: string; step: CommandStep }[] = [
  {
    id: 'uptime',
    get name() {
      return translate('terminal:collectHostUptime');
    },
    step: {
      get name() {
        return translate('terminal:hostUptime');
      },
      script: 'uptime',
      timeout_seconds: 60,
      check: { kind: 'exit', expected: '0' },
    },
  },
  {
    id: 'disk',
    get name() {
      return translate('terminal:rootFilesystemUsageBelow80');
    },
    step: {
      get name() {
        return translate('terminal:rootFilesystemUsage');
      },
      script: `df -P / | awk 'NR == 2 { gsub(/%/, "", $5); print "{\\"used_percent\\":" $5 "}" }'`,
      timeout_seconds: 60,
      check: {
        kind: 'json',
        source: 'stdout',
        pointer: '/used_percent',
        operator: 'lt',
        expected: '80',
      },
    },
  },
  {
    id: 'service',
    get name() {
      return translate('terminal:systemdServiceIsRunning');
    },
    step: {
      get name() {
        return translate('terminal:serviceState');
      },
      script: 'systemctl is-active -- {{service}}',
      timeout_seconds: 60,
      check: { kind: 'text', source: 'stdout', expected: 'active' },
    },
  },
];
export default function CommandTaskEditor({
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
}: CommandTasksViews['commandTaskEditor']) {
  return (
    <section
      className="command-editor"
      aria-label={
        inspecting
          ? translate('terminal:inspectionContents')
          : translate('terminal:commandContents')
      }
    >
      <div className="command-editor-toolbar">
        <SelectControl
          aria-label={translate('terminal:savedTasks')}
          value={task.id}
          disabled={submitting || loading}
          onChange={(event) => {
            const value = tasks.find((item) => item.id === event.target.value);
            requestChoose(value || emptyTask(inspecting), section);
          }}
        >
          <option value="">
            {inspecting ? translate('terminal:newInspection') : translate('terminal:temporaryRun')}
          </option>
          {tasks
            .filter((value) => isInspection(value) === inspecting)
            .map((value) => (
              <option key={value.id} value={value.id}>
                {value.name}
              </option>
            ))}
        </SelectControl>
        {task.id && (
          <>
            <span className="muted">
              {dirty ? translate('terminal:unsavedChanges') : translate('terminal:savedTask')}
            </span>
            <Button
              size="sm"
              color="danger"
              variant="light"
              isDisabled={submitting}
              onPress={() => setDeletingTask(true)}
            >
              {translate('terminal:deleteTask')}
            </Button>
          </>
        )}
        {inspecting ? (
          <SelectControl
            aria-label={translate('terminal:useReadOnlyInspectionExamples')}
            value=""
            disabled={submitting}
            onChange={(event) => {
              const example = examples.find((item) => item.id === event.target.value);
              if (example)
                requestChoose(
                  {
                    ...emptyTask(true),
                    name: example.step.name,
                    steps: [{ ...example.step, check: { ...example.step.check! } }],
                  },
                  'inspect',
                );
            }}
          >
            <option value="">{translate('terminal:linuxReadOnlyExamples')}</option>
            {examples.map((example) => (
              <option key={example.id} value={example.id}>
                {example.name}
              </option>
            ))}
          </SelectControl>
        ) : (
          !!snippets.length && (
            <SelectControl
              aria-label={translate('terminal:useCommandSnippet')}
              value=""
              disabled={submitting}
              onChange={(event) => {
                const snippet = snippets.find((item) => item.id === event.target.value);
                if (snippet)
                  requestChoose(
                    {
                      ...emptyTask(),
                      steps: [{ name: snippet.name, script: snippet.body, timeout_seconds: 60 }],
                    },
                    'execute',
                  );
              }}
            >
              <option value="">{translate('terminal:useCommandSnippet2')}</option>
              {snippets.map((snippet) => (
                <option key={snippet.id} value={snippet.id}>
                  {snippet.name}
                </option>
              ))}
            </SelectControl>
          )
        )}
      </div>
      {task.steps.map((step, index) => (
        <fieldset className="command-step" key={index} disabled={submitting}>
          {(task.steps.length > 1 || inspecting) && (
            <div className="command-step-heading">
              <label className="form-field">
                {inspecting
                  ? translate('terminal:checkName')
                  : translate('terminal:step2', { value1: index + 1 })}
                <input
                  aria-label={translate('terminal:name2', {
                    value1: inspecting ? translate('terminal:check') : translate('terminal:step'),
                    value2: index + 1,
                  })}
                  maxLength={128}
                  value={step.name}
                  onChange={(event) => updateStep(index, { name: event.target.value })}
                />
              </label>
              <div className="button-row">
                {task.steps.length > 1 && (
                  <>
                    <button
                      className="session-tool"
                      disabled={index === 0}
                      onClick={() =>
                        setTask((previous) => {
                          const steps = [...previous.steps];
                          [steps[index - 1], steps[index]] = [steps[index], steps[index - 1]];
                          return { ...previous, steps };
                        })
                      }
                    >
                      {translate('terminal:moveUp')}
                    </button>
                    <button
                      className="session-tool"
                      onClick={() =>
                        setTask((previous) => ({
                          ...previous,
                          steps: previous.steps.filter((_, i) => i !== index),
                        }))
                      }
                    >
                      {translate('terminal:remove')}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
          {step.check?.kind !== 'file' && (
            <label className="form-field">
              {inspecting ? translate('terminal:collectionCommand') : translate('terminal:command')}
              <textarea
                className="command-source command-script"
                aria-label={translate('terminal:command2', {
                  value1: inspecting ? translate('terminal:check') : translate('terminal:step'),
                  value2: index + 1,
                })}
                rows={task.steps.length === 1 ? 7 : 4}
                placeholder={
                  inspecting
                    ? translate('terminal:enterACommandThatCollectsTheCheckResult')
                    : translate('terminal:enterCommandsToExecuteOnSelectedHosts')
                }
                value={step.script}
                maxLength={32768}
                spellCheck={false}
                onChange={(event) => updateStep(index, { script: event.target.value })}
              />
            </label>
          )}
          {inspecting && (
            <CommandCheckEditor
              check={step.check}
              onChange={(check) =>
                updateStep(index, {
                  check,
                  ...(check?.kind === 'file' ? { script: '' } : {}),
                })
              }
            />
          )}
          <details className="command-step-options">
            <summary>
              {translate('terminal:stepSettingsTimeout')}
              {step.timeout_seconds} {translate('terminal:seconds')}
            </summary>
            <label className="form-field">
              {translate('terminal:timeoutSeconds')}
              <input
                type="number"
                min={1}
                max={600}
                value={step.timeout_seconds}
                onChange={(event) =>
                  updateStep(index, { timeout_seconds: Number(event.target.value) })
                }
              />
            </label>
          </details>
        </fieldset>
      ))}
      <Button
        className="command-add-step"
        size="sm"
        variant="light"
        isDisabled={submitting || task.steps.length >= 16}
        onPress={() =>
          setTask((previous) => ({
            ...previous,
            steps: [
              ...previous.steps,
              {
                name: `${inspecting ? translate('terminal:check') : translate('terminal:step')} ${previous.steps.length + 1}`,
                script: '',
                timeout_seconds: 60,
                ...(inspecting ? { check: { kind: 'exit', expected: '0' } } : {}),
              },
            ],
          }))
        }
      >
        {translate('terminal:add')}
        {inspecting ? translate('terminal:check') : translate('terminal:step')}
      </Button>
      {!!names.length && (
        <section
          className="command-parameters"
          aria-label={translate('terminal:executionParameters')}
        >
          <h3>{translate('terminal:executionParameters')}</h3>
          {names.map((name) => (
            <label className="form-field" key={name}>
              {name}
              <input
                maxLength={4096}
                value={parameters[name] || ''}
                disabled={submitting}
                onChange={(event) =>
                  setParameters((previous) => ({ ...previous, [name]: event.target.value }))
                }
              />
            </label>
          ))}
          <details open>
            <summary>{translate('terminal:executionPreview')}</summary>
            {expanded.map((step, index) => (
              <pre className="command-output" key={index}>
                {step.check?.kind === 'file' ? step.check.file_path : step.script}
              </pre>
            ))}
          </details>
        </section>
      )}
      {needsBaseline && (
        <label className="form-field">
          {translate('terminal:baselineHost')}
          <SelectControl
            value={baselineTarget}
            disabled={submitting}
            onChange={(event) => setBaselineTarget(event.target.value)}
          >
            <option value="">{translate('terminal:selectAConnectedSSHHost')}</option>
            {targets
              .filter((target) => !target.disconnected)
              .map((target) => (
                <option key={target.id} value={target.id}>
                  {target.name} · {target.address}
                </option>
              ))}
          </SelectControl>
        </label>
      )}
      <details className="command-execution-options">
        <summary>{translate('terminal:executionSettings')}</summary>
        <div className="command-strategy-fields">
          <label className="form-field">
            {translate('terminal:hostConcurrency')}
            <input
              type="number"
              min={1}
              max={3}
              value={task.concurrency ?? 3}
              disabled={submitting}
              onChange={(event) =>
                setTask((previous) => ({
                  ...previous,
                  concurrency: Number(event.target.value),
                }))
              }
            />
          </label>
          <label className="form-field">
            {translate('terminal:hostsPerBatch')}
            <input
              type="number"
              min={1}
              max={64}
              value={task.batch_size || ''}
              placeholder={translate('terminal:allDestinations')}
              disabled={submitting}
              onChange={(event) =>
                setTask((previous) => ({
                  ...previous,
                  batch_size: Number(event.target.value),
                }))
              }
            />
          </label>
        </div>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={!!task.first_host_approval}
            disabled={submitting}
            onChange={(event) =>
              setTask((previous) => ({
                ...previous,
                first_host_approval: event.target.checked,
              }))
            }
          />
          {translate('terminal:confirmAfterTheFirstHostFinishesBeforeRunning')}
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={!!task.stop_all_on_failure}
            disabled={submitting}
            onChange={(event) =>
              setTask((previous) => ({
                ...previous,
                stop_all_on_failure: event.target.checked,
              }))
            }
          />
          {translate('terminal:stopSchedulingFurtherHostsIfAnyHostFails')}
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={task.stop_on_failure}
            disabled={submitting}
            onChange={(event) =>
              setTask((previous) => ({
                ...previous,
                stop_on_failure: event.target.checked,
              }))
            }
          />
          {translate('terminal:stopSubsequentStepsOnAHostAfterFailure')}
        </label>
        {task.steps.length > 1 && (
          <p className="muted">{translate('terminal:eachStepUsesASeparateShellDirectoriesAnd')}</p>
        )}
      </details>
    </section>
  );
}
