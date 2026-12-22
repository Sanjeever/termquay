import { statusLabel } from '../../i18n/status';
import { eventError, errorMessage } from '../../lib/errors.ts';
import { t as translate, currentLocale } from '../../i18n/index.ts';
import { lazy, Suspense } from 'react';
import { Button } from '../../components/ui';
import ErrorNotice from '../../components/ErrorNotice';
import CommandRunResults from './CommandRunResults';
import type { CommandTasksViews } from './useCommandTasks';
import { isInspection } from './commandDraft';
const CommandRunComparison = lazy(() => import('./CommandRunComparison'));
const checkLabels: Record<string, string> = {
  get exit() {
    return translate('terminal:exitCode2');
  },
  get text() {
    return translate('terminal:outputContains');
  },
  get regex() {
    return translate('terminal:outputMatchesRegex');
  },
  get json() {
    return translate('terminal:jSONField');
  },
  get file() {
    return translate('terminal:fileMatchesBaseline');
  },
};
const operatorLabels: Record<string, string> = {
  get eq() {
    return translate('terminal:equalTo');
  },
  get ne() {
    return translate('terminal:notEqualTo');
  },
  get gt() {
    return translate('terminal:greaterThan');
  },
  get gte() {
    return translate('terminal:greaterThanOrEqualTo');
  },
  get lt() {
    return translate('terminal:lessThan');
  },
  get lte() {
    return translate('terminal:lessThanOrEqualTo');
  },
};
export default function CommandHistory({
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
}: CommandTasksViews['commandHistory']) {
  return (
    <div className="command-history-layout">
      <aside className="command-history-list" aria-label={translate('terminal:runHistory')}>
        <ErrorNotice message={historyError}>
          <button className="session-tool" onClick={onRefresh}>
            {translate('terminal:retryReading')}
          </button>
        </ErrorNotice>
        {runs.map((item) => (
          <button
            key={item.id}
            disabled={submitting}
            className={`command-history-item ${item.id === runID ? 'selected' : ''}`}
            aria-pressed={item.id === runID}
            onClick={() => {
              setRunID(item.id);
              setError('');
            }}
          >
            <strong>{item.name}</strong>
            <span>
              {statusLabel(item.state_code, item.state)} · {item.completed}/{item.total}
            </span>
            <small>
              {new Date(item.started_at).toLocaleString(currentLocale())}
              {item.saved ? translate('terminal:saved') : ''}
            </small>
          </button>
        ))}
        {!runs.length && !historyError && (
          <div className="command-history-empty">
            <p className="muted">{translate('terminal:noRunHistory')}</p>
            <Button size="sm" variant="bordered" onPress={() => switchSection('execute')}>
              {translate('terminal:executeCommands')}
            </Button>
          </div>
        )}
      </aside>
      <section className="command-run-view" aria-label={translate('terminal:currentRun')}>
        {summary && (
          <>
            <div className="command-run-heading">
              <div>
                <h2>{summary.name}</h2>
                <span className="muted">
                  {statusLabel(summary.state_code, summary.state)} {translate('terminal:completed')}
                  {summary.completed}/{summary.total} {translate('terminal:items')}
                </span>
              </div>
              <div className="button-row">
                {activeRun ? (
                  <Button
                    size="sm"
                    color="danger"
                    variant="light"
                    isLoading={submitting}
                    onPress={() => void controlRun()}
                  >
                    {translate('terminal:requestCancellation')}
                  </Button>
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="bordered"
                      isDisabled={!record || submitting}
                      onPress={() => prepareAgain()}
                    >
                      {translate('terminal:runAgain')}
                    </Button>
                    <Button
                      size="sm"
                      variant="light"
                      isDisabled={summary.saved || submitting || loadingRecord}
                      onPress={() => setSavingHistory(true)}
                    >
                      {summary.saved
                        ? translate('terminal:savedEncrypted')
                        : translate('terminal:saveRecord')}
                    </Button>
                    <Button
                      size="sm"
                      color="danger"
                      variant="light"
                      isDisabled={submitting}
                      onPress={() => setDeletingHistory(true)}
                    >
                      {translate('terminal:remove')}
                    </Button>
                  </>
                )}
              </div>
            </div>
            <progress
              className="command-run-progress"
              value={summary.completed}
              max={summary.total || 1}
              aria-label={translate('terminal:executionProgress')}
            />
            <ErrorNotice message={errorMessage(eventError(summary)) || ''} />
            {waiting && (
              <div className="command-run-approval" role="status">
                <strong>{translate('terminal:firstHostFinishedReviewItsResults')}</strong>
                <div className="button-row">
                  <Button
                    size="sm"
                    color="primary"
                    isLoading={submitting}
                    onPress={() => void controlRun(true)}
                  >
                    {translate('terminal:continueRemainingHosts')}
                  </Button>
                  <Button
                    size="sm"
                    variant="light"
                    isDisabled={submitting}
                    onPress={() => void controlRun()}
                  >
                    {translate('terminal:stopFurtherExecution')}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
        {loadingRecord && (
          <p className="muted" role="status">
            {translate('terminal:readingExecutionResults')}
          </p>
        )}
        {record && (
          <>
            <details className="command-run-definition">
              <summary>
                {translate('terminal:currentRun2')}
                {new Set(results.map((item) => item.target.id)).size} {translate('terminal:hosts2')}
                {record.task.steps?.length || 0} {translate('terminal:steps')}
              </summary>
              {record.task.steps?.map((step, index) => (
                <div key={index}>
                  <strong>{step.name}</strong>
                  <pre className="command-output">
                    {step.check?.kind === 'file' ? step.check.file_path : step.script}
                  </pre>
                  {step.check && (
                    <p className="muted">
                      {translate('terminal:passCondition2')}
                      {checkLabels[step.check.kind]}
                      {step.check.pointer && ` ${step.check.pointer}`}{' '}
                      {operatorLabels[step.check.operator || '']} {step.check.expected}
                    </p>
                  )}
                </div>
              ))}
            </details>
            <CommandRunResults
              key={record.summary.id}
              results={results}
              steps={record.task.steps || []}
              inspecting={isInspection(record.task)}
              finished={!activeRun}
            />
            {!activeRun && (
              <div className="command-history-tools">
                <Button
                  size="sm"
                  variant="light"
                  isDisabled={submitting}
                  onPress={() => prepareAgain(true)}
                >
                  {translate('terminal:prepareRerunOnFailedHostsAllSteps')}
                </Button>
                <Button
                  size="sm"
                  variant="light"
                  aria-expanded={comparingRuns}
                  onPress={() => setComparingRuns(!comparingRuns)}
                >
                  {translate('terminal:compareWithAnotherRun2')}
                </Button>
              </div>
            )}
            {comparingRuns && (
              <Suspense
                fallback={<p role="status">{translate('terminal:loadingRunComparison')}</p>}
              >
                <CommandRunComparison
                  key={record.summary.id}
                  current={{ ...record, results }}
                  runs={runs}
                />
              </Suspense>
            )}
          </>
        )}
      </section>
    </div>
  );
}
