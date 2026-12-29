import {
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import AttachContext from '../ai/AttachContext';
import { Button } from '../../components/ui';
import { Events } from '@wailsio/runtime';
import { useTranslation } from 'react-i18next';
import {
  SubscribeMonitor,
  UnsubscribeMonitor,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  Counter,
  Sample,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/monitor/models';
import Icon from '../../components/Icon';
import ResizeHandle from '../../components/layout/ResizeHandle';
import Tooltip from '../../components/Tooltip';
import { currentLocale, t } from '../../i18n';
import { useMessageState } from '../../i18n/useMessageState';
import { errorMessage, eventError } from '../../lib/errors';
import { bytes, rate, percent } from './chartData';
import { createPortal } from 'react-dom';
import { MonitorHost } from '../../components/layout/WorkbenchSlots';
import { createHistory, historyPoints, recordSample, sampleGap, type Point } from './history';
import type { PlotId } from './MonitorCharts';

const MonitorCharts = lazy(() => import('./MonitorCharts'));
const InspectionDialog = lazy(() => import('./InspectionDialog'));
const widthKey = 'termquay.layout.monitor-width';
const minWidth = 220;
const maxWidth = 680;

function DeviceDetails({
  items,
  fresh,
  network,
}: {
  items: Counter[] | null | undefined;
  fresh: boolean;
  network?: boolean;
}) {
  if (!items?.length) return null;
  return (
    <details className="monitor-details">
      <summary>{network ? t('monitor:networkInterfaces') : t('monitor:blockDevices')}</summary>
      <dl className="monitor-device-list">
        {items.map((item) => (
          <div key={item.name}>
            <dt>{item.name}</dt>
            <dd>
              {t(network ? 'monitor:downloadRate' : 'monitor:readRate', {
                rate: rate(fresh ? item.read_rate : null),
              })}
            </dd>
            <dd>
              {t(network ? 'monitor:uploadRate' : 'monitor:writeRate', {
                rate: rate(fresh ? item.write_rate : null),
              })}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export default function MonitorPanel({
  id,
  connected = true,
  remote,
  target,
  visible,
  showSummary,
  onShow,
  onClose,
  onDirectory,
  onFile,
  demoSamples,
  leadingDockWidth = 0,
}: {
  id: string;
  /** Live SSH ownership is independent of which workbench panel is visible. */
  connected?: boolean;
  remote?: import('../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models').RemoteEnvironment;
  target?: string;
  visible: boolean;
  showSummary?: boolean;
  onShow?(): void;
  onClose(): void;
  onDirectory?(path: string): void;
  onFile?(path: string): Promise<void>;
  demoSamples?: Sample[];
  leadingDockWidth?: number;
}) {
  useTranslation();
  const host = useContext(MonitorHost);
  const summary = showSummary && connected && onShow && host;
  const readingVisible = visible || !!summary;
  const capacity = useRef<HTMLDetailsElement>(null);
  const revealCapacity = useRef(false);
  const [sample, setSample] = useState<Sample>();
  const [points, setPoints] = useState<Point[]>([]);
  const [error, setError] = useMessageState('');
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [full, setFull] = useState(false);
  const [expanded, setExpanded] = useState<PlotId>();
  const [width, setWidth] = useState(() =>
    demoSamples
      ? 260
      : Math.max(minWidth, Math.min(maxWidth, Number(localStorage.getItem(widthKey)) || 260)),
  );
  const [inspection, setInspection] = useState<'cpu' | 'memory' | 'services'>();
  const operations = useRef(Promise.resolve());
  const history = useRef(createHistory());
  const latestReading = useRef<{ sample?: Sample; error?: unknown }>({});
  const displaying = useRef(false);
  const content = useRef<HTMLElement>(null);
  const previousID = useRef(id);

  useEffect(() => {
    if (!visible || previousID.current !== id) {
      setInspection(undefined);
      setExpanded(undefined);
      setFull(false);
    }
    previousID.current = id;
    if (visible && revealCapacity.current && capacity.current) {
      capacity.current.open = true;
      capacity.current.scrollIntoView({ block: 'nearest' });
      capacity.current.querySelector('summary')?.focus();
    }
    revealCapacity.current = false;
  }, [id, visible]);
  useLayoutEffect(() => {
    history.current = createHistory();
    for (const entry of demoSamples ?? [])
      recordSample(history.current, entry, Date.parse(entry.time));
    latestReading.current = { sample: demoSamples?.[demoSamples.length - 1] };
  }, [id, demoSamples]);
  const displayReadings = useCallback(() => {
    const reading = latestReading.current;
    setPoints(historyPoints(history.current));
    setSample(reading.sample);
    setError(reading.error);
    setNow(demoSamples && reading.sample ? Date.parse(reading.sample.time) : Date.now());
  }, [demoSamples, setError]);
  useLayoutEffect(() => {
    displaying.current = readingVisible;
    if (!readingVisible) return;
    displayReadings();
    if (demoSamples || !connected) return;
    const timer = window.setInterval(() => setNow(Date.now()), 3000);
    return () => clearInterval(timer);
  }, [id, readingVisible, connected, demoSamples, displayReadings]);
  useEffect(() => {
    if (demoSamples) return;
    const timer = window.setTimeout(() => localStorage.setItem(widthKey, String(width)), 180);
    return () => clearTimeout(timer);
  }, [width, demoSamples]);
  useEffect(() => {
    if (!connected || demoSamples) return;
    let disposed = false;
    const off = Events.On('monitor:sample', (event) => {
      const update = event.data as { id: string; sample: Sample | null; error: string };
      if (update.id !== id || disposed) return;
      recordSample(
        history.current,
        update.sample,
        update.sample ? Date.parse(update.sample.time) : Date.now(),
      );
      latestReading.current = {
        sample: update.sample ?? latestReading.current.sample,
        error: eventError(update),
      };
      if (displaying.current) displayReadings();
    });
    const subscription = operations.current.then(async () => {
      if (disposed) return false;
      await SubscribeMonitor(id);
      return true;
    });
    const active = subscription.catch((reason) => {
      if (!disposed) {
        latestReading.current.error = reason;
        if (displaying.current) displayReadings();
      }
      return false;
    });
    return () => {
      disposed = true;
      off();
      operations.current = active
        .then(async (subscribed) => {
          if (subscribed) await UnsubscribeMonitor(id);
        })
        .catch((reason) => console.error(reason));
    };
  }, [id, connected, retry, demoSamples, displayReadings]);

  const sampleTime = sample ? Date.parse(sample.time) : undefined;
  const stale = !connected || (sampleTime !== undefined && now - sampleTime > sampleGap);
  const latest = points[points.length - 1];
  const current = !error && !stale && latest?.time === sampleTime ? latest : undefined;
  const fileSystems = sample?.file_systems;
  const filesystemError = errorMessage(eventError(fileSystems));
  const freshFilesystems =
    connected && !!fileSystems && !filesystemError && now - Date.parse(fileSystems.time) <= 45000;
  const systemDrive = sample?.system_drive || '/';
  const rootFS = freshFilesystems
    ? fileSystems.items?.find((fs) => fs.target === systemDrive)
    : undefined;
  function inspect(order: 'cpu' | 'memory') {
    onShow?.();
    if (!demoSamples && remote && ['linux', 'windows'].includes(remote.os)) setInspection(order);
    else setExpanded(order);
  }

  return (
    <div
      className={`monitor-dock${expanded ? ' monitor-dock-expanded' : ''}`}
      data-full={full}
      onKeyDown={(event) => {
        if (full && !expanded && !inspection && event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault();
          setFull(false);
        }
      }}
      data-workspace-panel="monitor"
      tabIndex={-1}
      hidden={!visible}
      style={
        {
          '--monitor-width': `${width}px`,
          '--monitor-leading-dock': `${leadingDockWidth}px`,
        } as CSSProperties
      }
    >
      {summary &&
        createPortal(
          error || stale ? (
            <button className="error" onClick={onShow}>
              {error ? t('monitor:monitoringCollectionFailed') : t('monitor:sampleExpired')}
            </button>
          ) : (
            <>
              <button onClick={() => inspect('cpu')}>
                CPU
                {current && (
                  <svg
                    className="status-cpu-history"
                    width="48"
                    height="14"
                    viewBox="0 0 48 14"
                    aria-hidden="true"
                  >
                    {points.slice(-16).map((point) => {
                      const offset = Math.round((current.time - point.time) / 3000);
                      if (point.cpu == null || offset < 0 || offset >= 16) return null;
                      const height = Math.max(1, Math.round(14 * Math.min(1, point.cpu / 100)));
                      return (
                        <rect
                          key={point.time}
                          x={45 - 3 * offset}
                          y={14 - height}
                          width="2"
                          height={height}
                          rx="1"
                        />
                      );
                    })}
                  </svg>
                )}
                <b>{percent(current?.cpu)}</b>
              </button>
              <button onClick={() => inspect('memory')}>
                {t('monitor:memory')} <b>{percent(current?.memory)}</b>
              </button>
              {rootFS && rootFS.size > 0 && (
                <button
                  title={t('monitor:filesystems')}
                  onClick={() => {
                    revealCapacity.current = true;
                    onShow();
                  }}
                >
                  {systemDrive} <b>{percent((100 * rootFS.used) / rootFS.size)}</b>
                </button>
              )}
              <button
                className="status-network"
                title={t('monitor:network')}
                onClick={() => {
                  setExpanded('network');
                  onShow();
                }}
              >
                ↓ {rate(current?.networkRead)} ↑ {rate(current?.networkWrite)}
              </button>
            </>
          ),
          summary,
        )}
      {!full && !expanded && (
        <ResizeHandle
          label={t('monitor:monitoringPanelWidth')}
          value={width}
          min={minWidth}
          max={maxWidth}
          onChange={setWidth}
          reverse
        />
      )}
      <aside ref={content} className="monitor-panel" aria-label={t('monitor:serverMonitoring')}>
        <div className="sidebar-heading">
          <h2>{t('monitor:monitoring')}</h2>
          <Tooltip content={t(full ? 'monitor:returnSidebar' : 'monitor:fullView')}>
            <button
              className="monitor-expand"
              type="button"
              aria-label={t(full ? 'monitor:returnSidebar' : 'monitor:fullView')}
              aria-pressed={full}
              onClick={() => setFull(!full)}
            >
              {full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          </Tooltip>
          {current && sample && (
            <AttachContext
              label={t('ai:metrics')}
              read={() =>
                JSON.stringify(
                  { ...sample, file_systems: freshFilesystems ? fileSystems : undefined },
                  null,
                  2,
                )
              }
            />
          )}
          <button
            type="button"
            className="session-tool"
            disabled={
              !connected || !!demoSamples || !remote || !['windows', 'linux'].includes(remote.os)
            }
            onClick={() => setInspection('services')}
          >
            {t('monitor:processesAndServices')}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t('monitor:collapseMonitoringPanel')}
            onClick={onClose}
          >
            <Icon name="close" width="15" />
          </button>
        </div>
        {error ? (
          <div className="monitor-error">
            <p className="error" role="alert">
              {t('monitor:monitoringCollectionFailed')}
            </p>
            <Button
              size="sm"
              variant="bordered"
              isDisabled={!connected}
              onPress={() => setRetry((v) => v + 1)}
            >
              {t('monitor:retry')}
            </Button>
            <details>
              <summary>{t('monitor:technicalDetails')}</summary>
              <p className="error">{error}</p>
            </details>
          </div>
        ) : (
          !sample && (
            <p className="muted" role="status">
              {t('monitor:waitingForFirstSample')}
            </p>
          )
        )}
        {visible && points.length > 0 && (
          <Suspense
            fallback={
              <p role="status" className="muted">
                {t('monitor:loadingTrends')}
              </p>
            }
          >
            <MonitorCharts
              key={id}
              points={points}
              current={current}
              expanded={expanded}
              onExpand={(plot) => {
                setExpanded(plot);
                if (plot && content.current) content.current.scrollTop = 0;
              }}
              onInspect={demoSamples || !connected ? undefined : setInspection}
            />
          </Suspense>
        )}
        {!expanded && sample && (
          <>
            <details ref={capacity} className="monitor-details monitor-capacity">
              <summary>
                <span>{t('monitor:filesystems')}</span>
                <span className="monitor-capacity-value">
                  {systemDrive} {rootFS ? `${bytes(rootFS.used)} / ${bytes(rootFS.size)}` : '—'}
                </span>
                {rootFS && rootFS.size > 0 && (
                  <meter
                    className="monitor-root-meter"
                    min={0}
                    max={rootFS.size}
                    value={rootFS.used}
                    aria-label={t('monitor:rootCapacityUsed')}
                  />
                )}
              </summary>
              {filesystemError ? (
                <p className="error" role="alert">
                  {filesystemError}
                </p>
              ) : (
                fileSystems?.items?.map((fs, index) => (
                  <div className="metric filesystem-metric" key={`${fs.target}:${index}`}>
                    <Tooltip content={`${fs.source} · ${fs.type}`}>
                      <strong>{fs.target}</strong>
                    </Tooltip>
                    <span>{freshFilesystems ? `${bytes(fs.used)} / ${bytes(fs.size)}` : '—'}</span>
                    <span className="muted">
                      {t('monitor:available')}
                      {freshFilesystems ? bytes(fs.available) : '—'}
                    </span>
                  </div>
                ))
              )}
            </details>
            <DeviceDetails items={sample.network} fresh={!!current} network />
            <DeviceDetails items={sample.disks} fresh={!!current} />
            {sample.uptime != null && (
              <div className="metric">
                {t('monitor:uptime', {
                  hours: Math.floor(sample.uptime / 3600),
                  minutes: Math.floor(sample.uptime / 60) % 60,
                })}
              </div>
            )}
            {sample.warnings?.map((warning) => (
              <p className="error" key={warning}>
                {warning}
              </p>
            ))}
          </>
        )}
        {sample && (
          <div className="monitor-status">
            <span>{sample.system}</span>
            <span className={`sample-time ${stale || error ? 'error' : ''}`}>
              {stale || error
                ? t('monitor:sampleExpired')
                : sample.cpu == null
                  ? t('monitor:waitingForIncrementalSample')
                  : t('monitor:updatedAt')}
              {new Date(sample.time).toLocaleTimeString(currentLocale())}
            </span>
          </div>
        )}
        {inspection && visible && !demoSamples && (
          <Suspense
            fallback={
              <p role="status" className="muted">
                {t('monitor:loadingDiagnostics')}
              </p>
            }
          >
            <InspectionDialog
              windows={remote?.os === 'windows' ? remote : undefined}
              target={target}
              key={id}
              workspace={id}
              initialOrder={inspection}
              onDirectory={
                onDirectory
                  ? (path) => {
                      setFull(false);
                      onDirectory(path);
                    }
                  : undefined
              }
              onFile={
                onFile
                  ? async (path) => {
                      await onFile(path);
                      setFull(false);
                    }
                  : undefined
              }
              onClose={() => setInspection(undefined)}
            />
          </Suspense>
        )}
      </aside>
    </div>
  );
}
