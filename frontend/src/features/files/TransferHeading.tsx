import type useTransferPanel from './useTransferPanel';

import { t as translate } from '../../i18n/index.ts';
import Tooltip from '../../components/Tooltip';
import SelectControl from '../../components/SelectControl';
import Icon from '../../components/Icon';
import { SetTransferRate } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import { Button, PopoverTrigger, PopoverContent } from '../../components/ui';
import { Popover } from '../../components/Popover';
const states: Record<string, string> = {
  get queued() {
    return translate('files:queued');
  },
  get running() {
    return translate('files:transferring');
  },
  get done() {
    return translate('files:completed');
  },
  get cancelled() {
    return translate('files:canceled');
  },
  get failed() {
    return translate('files:failed');
  },
  get skipped() {
    return translate('files:skipped');
  },
};

export default function TransferHeading({ model }: { model: ReturnType<typeof useTransferPanel> }) {
  const {
    tasks,
    onClose,
    filter,
    setFilter,
    rate,
    setRate,
    rateError,
    setRateError,
    optionsOpen,
    setOptionsOpen,
    setClearing,
    ended,
    retained,
  } = model;

  return (
    <>
      <div className="transfer-heading">
        <h2>{translate('files:transfers')}</h2>
        {!!tasks.items.length && (
          <>
            <span className="muted">
              {tasks.running} {translate('files:active')}
              {tasks.waiting} {translate('files:queued2')}
              {tasks.failed ? translate('files:failed2', { value1: tasks.failed }) : ''}
            </span>
            <SelectControl
              aria-label={translate('files:transferStateFilter')}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="all">{translate('files:allStates')}</option>
              {Object.entries(states).map(([state, label]) => (
                <option key={state} value={state}>
                  {label}
                </option>
              ))}
            </SelectControl>
            {!!ended.length && (
              <Button
                size="sm"
                variant="light"
                onPress={() => (retained.length ? setClearing(true) : void tasks.clearFinished())}
              >
                {tasks.running || tasks.waiting
                  ? translate('files:clearFinished')
                  : translate('files:clearList')}
              </Button>
            )}
          </>
        )}
        <div className="transfer-heading-actions">
          <Popover
            isOpen={optionsOpen}
            onOpenChange={(open) => {
              setOptionsOpen(open);
              if (!open) setRateError('');
            }}
            placement="top-end"
          >
            <PopoverTrigger>
              <Tooltip content={translate('files:transferOptions')}>
                <button className="icon-button" aria-label={translate('files:transferOptions')}>
                  <Icon name="settings" width="15" />
                </button>
              </Tooltip>
            </PopoverTrigger>
            <PopoverContent
              className="transfer-options"
              aria-label={translate('files:transferOptions')}
            >
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void SetTransferRate(rate)
                    .then(() => {
                      setRateError('');
                      setOptionsOpen(false);
                    })
                    .catch((e) => setRateError(e));
                }}
              >
                <label htmlFor="transfer-rate">{translate('files:rateLimitPerTask')}</label>
                <div className="button-row">
                  <Tooltip content={translate('files:0MeansUnlimited')}>
                    <input
                      id="transfer-rate"
                      type="number"
                      min={0}
                      max={1048576}
                      required
                      aria-label={translate('files:rateLimitPerTaskInKiBS0')}
                      value={rate}
                      onChange={(e) => setRate(Number(e.target.value))}
                    />
                  </Tooltip>{' '}
                  KiB/s
                </div>
                {rateError && (
                  <p role="alert" className="error">
                    {rateError}
                  </p>
                )}
                <Button size="sm" type="submit" color="primary">
                  {translate('files:apply')}
                </Button>
              </form>
            </PopoverContent>
          </Popover>
          <Tooltip content={translate('files:collapseTransferPanel')}>
            <button
              className="icon-button"
              aria-label={translate('files:collapseTransferPanel')}
              onClick={onClose}
            >
              <Icon name="close" width="15" />
            </button>
          </Tooltip>
        </div>
      </div>
    </>
  );
}
