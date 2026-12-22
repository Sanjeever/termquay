import { t as translate } from '../../i18n/index.ts';
import { ClipboardCheck, History, Terminal } from 'lucide-react';
import { Button } from '../../components/ui';
import ErrorNotice from '../../components/ErrorNotice';

import CommandTargets from './CommandTargets';
import CommandHistory from './CommandHistory';
import CommandTaskEditor from './CommandTaskEditor';
import CommandTaskDialogs from './CommandTaskDialogs';
import useCommandTasks, { type CommandTasksWorkspaceProps } from './useCommandTasks';

export default function CommandTasksWorkspace(props: CommandTasksWorkspaceProps) {
  const {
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
    commandHistory,
    commandTaskEditor,
    commandTaskDialogs,
  } = useCommandTasks(props);
  return (
    <div className="command-tasks-workspace" aria-label={translate('terminal:multiHostOperations')}>
      <header className="command-workspace-header">
        <h1 className="sr-only">{translate('terminal:multiHostOperations')}</h1>
        <nav
          className="command-workspace-sections"
          aria-label={translate('terminal:multiHostOperationsView')}
        >
          {(
            [
              ['execute', translate('terminal:executeCommands'), Terminal],
              ['inspect', translate('terminal:inspect'), ClipboardCheck],
              ['history', translate('terminal:runHistory'), History],
            ] as const
          ).map(([value, label, SectionIcon]) => (
            <button
              key={value}
              aria-current={section === value ? 'page' : undefined}
              disabled={submitting}
              onClick={() => switchSection(value)}
            >
              <SectionIcon size={15} aria-hidden />
              {label}
              {value === 'history' && runs.some((item) => !item.finished_at) && (
                <span>{runs.filter((item) => !item.finished_at).length}</span>
              )}
            </button>
          ))}
        </nav>
      </header>
      <ErrorNotice
        message={error || (section === 'execute' ? snippetError : '')}
        onDismiss={error ? () => setError('') : undefined}
      />
      {section === 'history' ? (
        <CommandHistory {...commandHistory} />
      ) : (
        <>
          <div className="command-editor-layout">
            <aside
              className="command-targets-pane"
              aria-label={translate('terminal:destinationHosts')}
            >
              <div className="command-pane-heading">
                <h2>{translate('terminal:destinationHosts')}</h2>
                <span className="muted">
                  {translate('terminal:selected')}
                  {selected.size} {translate('terminal:hosts')}
                </span>
              </div>
              <CommandTargets
                targets={targets}
                groups={groups}
                selected={selected}
                onChange={setSelected}
                onConnect={(target) => void connectTargets([target])}
                busy={submitting}
              />
              {!targets.length && (
                <Button size="sm" variant="bordered" onPress={onNewConnection}>
                  {translate('terminal:newSSHConnection')}
                </Button>
              )}
              {!!disconnected.length && (
                <Button
                  size="sm"
                  variant="bordered"
                  isLoading={submitting}
                  onPress={() => void connectTargets()}
                >
                  {translate('terminal:connectSelected')}
                  {disconnected.length} {translate('terminal:disconnectedHosts')}
                </Button>
              )}
              {connectionFailures.map((message, index) => (
                <p className="error" role="alert" key={index}>
                  {message}
                </p>
              ))}
            </aside>
            <CommandTaskEditor {...commandTaskEditor} />
          </div>
          <footer className="command-editor-footer">
            <span className="muted" role="status">
              {runReason ||
                translate('terminal:selectedHosts', {
                  value1: selected.size,
                  value2: task.steps.length,
                  value3: inspecting ? translate('terminal:check') : translate('terminal:step'),
                })}
            </span>
            <div className="button-row">
              <Button
                size="sm"
                variant="bordered"
                isDisabled={submitting || loading || invalid || (!!task.id && !dirty)}
                onPress={() => {
                  setTaskName(task.name);
                  setSavingTask(true);
                }}
              >
                {task.id ? translate('terminal:saveChanges') : translate('terminal:saveAsTask')}
              </Button>
              <Button
                size="sm"
                color="primary"
                isLoading={submitting}
                isDisabled={!!runReason || submitting}
                onPress={() => void run()}
              >
                {inspecting
                  ? translate('terminal:inspectHosts', { value1: selected.size })
                  : translate('terminal:executeOnHosts', { value1: selected.size })}
              </Button>
            </div>
          </footer>
        </>
      )}
      <CommandTaskDialogs {...commandTaskDialogs} />
    </div>
  );
}

export type { CommandTasksRequest } from './useCommandTasks';
