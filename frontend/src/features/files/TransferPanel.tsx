import { eventError, errorMessage } from '../../lib/errors.ts';
import { t as translate } from '../../i18n/index.ts';

import ErrorNotice from '../../components/ErrorNotice';
import ResizeHandle from '../../components/layout/ResizeHandle';
import { bytes } from './transferFormat';
import TransferHeading from './TransferHeading';
import TransferTable from './TransferTable';
import TransferDialogs from './TransferDialogs';

import useTransferPanel from './useTransferPanel';
export default function TransferPanel(props: Parameters<typeof useTransferPanel>[0]) {
  const model = useTransferPanel(props);
  const {
    tasks,
    height,
    onHeight,
    retry,
    rateError,
    setRateError,
    optionsOpen,
    clearing,
    removing,
    cancelTask,
    resumeTask,
    retained,
  } = model;

  return (
    <div
      className={`transfer-dock${tasks.items.length ? '' : ' transfer-empty'}`}
      style={{ height: tasks.items.length ? height : Math.min(height, 140) }}
    >
      {!!tasks.items.length && (
        <ResizeHandle
          label={translate('files:transferPanelHeight')}
          value={height}
          min={120}
          max={Math.max(120, Math.floor(window.innerHeight * 0.55))}
          onChange={onHeight}
          horizontal
          reverse
        />
      )}
      <section className="transfer-panel" aria-label={translate('files:transferTasks')}>
        <TransferHeading model={model} />
        {!resumeTask && !retry && !clearing && !removing && !cancelTask && (
          <ErrorNotice
            message={errorMessage(eventError(tasks))}
            onDismiss={
              tasks.errorKind === 'action' ? () => tasks.clearError(tasks.errorTask) : undefined
            }
          >
            {tasks.errorKind === 'load' && (
              <button className="session-tool" onClick={() => void tasks.refresh()}>
                {translate('files:reloadTransferList')}
              </button>
            )}
          </ErrorNotice>
        )}
        {!optionsOpen && <ErrorNotice message={rateError} onDismiss={() => setRateError('')} />}
        {!!retained.length && (
          <p className="transfer-batch-summary" role="status">
            {retained.length} {translate('files:itemsRetainStagingFiles')}
            {bytes(retained.reduce((sum, task) => sum + task.completed, 0))} ·{' '}
            {retained.filter((task) => task.resume_persisted).length}{' '}
            {translate('files:itemsCanResumeAfterRestart')}
          </p>
        )}
        <TransferTable model={model} />
      </section>
      <TransferDialogs model={model} />
    </div>
  );
}
