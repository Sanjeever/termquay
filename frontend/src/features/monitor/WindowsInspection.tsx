import { useEffect, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  InspectWindows,
  ChangeWindowsServiceState,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  WindowsRecord,
  WindowsInspection as Report,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import type { RemoteEnvironment } from '../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models';
import { Button } from '../../components/ui';
import ErrorNotice from '../../components/ErrorNotice';
import SelectControl from '../../components/SelectControl';
import { useMessageState } from '../../i18n/useMessageState';
import { currentLocale, t } from '../../i18n';
import { eventError } from '../../lib/errors';
import { sftpPath } from '../files/remotePath';
import { bytes, percent } from './chartData';

function useInspection(
  workspace: string,
  query: string,
  revision: number,
  search = '',
  unit = '',
  pid = 0,
  order = 'cpu',
) {
  const [report, setReport] = useState<Report>();
  const [error, setError] = useMessageState('');
  useEffect(() => {
    setError('');
    setReport(undefined);
    if (!query) return;
    let active = true;
    const request = InspectWindows(workspace, query, search, unit, order, pid);
    request
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((e) => {
        if (active) setError(e);
      });
    return () => {
      active = false;
      request.cancel();
    };
  }, [workspace, query, revision, search, unit, pid, order, setError]);
  return { report, error, loading: !!query && !error && !report };
}

type Action = 'start' | 'stop' | 'restart';
function ServiceActions({
  workspace,
  target,
  service,
  onChanged,
}: {
  workspace: string;
  target: string;
  service: WindowsRecord;
  onChanged(): void;
}) {
  const [action, setAction] = useState<Action>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useMessageState('');
  const pending = useRef<ReturnType<typeof ChangeWindowsServiceState>>();
  useEffect(
    () => () => {
      pending.current?.cancel();
      pending.current = undefined;
    },
    [],
  );
  async function execute() {
    if (!action || !service.name || !service.state || pending.current) return;
    setBusy(true);
    setError('');
    const request = ChangeWindowsServiceState(
      workspace,
      service.name,
      service.state,
      service.pid,
      action,
    );
    pending.current = request;
    try {
      const result = await request;
      if (pending.current !== request) return;
      if (result.exit_code !== 0 || result.error || result.truncated) {
        setError(
          t('monitor:refreshToVerifyServiceState', {
            value1:
              eventError(result) ||
              result.stderr ||
              t('monitor:serviceOperationFailedExitCode', { value1: result.exit_code }),
          }),
        );
      } else onChanged();
    } catch (e) {
      if (pending.current === request)
        setError(t('monitor:refreshToVerifyServiceState', { value1: String(e) }));
    } finally {
      if (pending.current === request) {
        pending.current = undefined;
        setBusy(false);
        setAction(undefined);
      }
    }
  }
  const actions: Action[] =
    service.state === 'Running'
      ? ['stop', 'restart']
      : service.state === 'Stopped'
        ? ['start']
        : [];
  return (
    <>
      <div className="button-row">
        {!action ? (
          actions.map((value) => (
            <Button size="sm" key={value} onPress={() => setAction(value)}>
              {t(`monitor:${value}`)}
            </Button>
          ))
        ) : (
          <>
            <strong>
              {t('monitor:confirmServiceOperation')} · {target} · {service.name} ·{' '}
              {t(`monitor:${action}`)}
            </strong>
            <Button size="sm" isDisabled={busy} onPress={() => setAction(undefined)}>
              {t('monitor:cancel')}
            </Button>
            <Button size="sm" color="danger" isLoading={busy} onPress={() => void execute()}>
              {t('monitor:confirmExecution')}
            </Button>
          </>
        )}
      </div>
      <ErrorNotice message={error} />
    </>
  );
}

function WindowsDetails({
  workspace,
  target,
  row,
  service,
  events,
  onChanged,
  onDirectory,
}: {
  workspace: string;
  target: string;
  row: WindowsRecord;
  service: boolean;
  events: boolean;
  onChanged(): void;
  onDirectory?(path: string): void;
}) {
  const { report, error, loading } = useInspection(
    workspace,
    service ? 'service_inspect' : 'process_inspect',
    0,
    '',
    service ? row.name : '',
    row.pid,
  );
  const logs = useInspection(workspace, service && events ? 'service_logs' : '', 0, '', row.name);
  const item = report?.items?.[0];
  const directory = item?.path ? sftpPath(item.path).split('/').slice(0, -1).join('/') : '';
  return (
    <section className="inspection-detail">
      {loading && <p role="status">{t('monitor:loadingDiagnostics')}</p>}
      <ErrorNotice message={error} />
      {item && (
        <>
          <strong>
            {item.name} · PID {item.pid}
          </strong>
          {service ? (
            <p>
              {item.display_name} · {item.state} · {item.start_mode} · {item.account}
            </p>
          ) : (
            <p>
              PPID {item.parent ?? 0} · {bytes(item.rss)} ·{' '}
              {item.started && new Date(item.started).toLocaleString(currentLocale())}
            </p>
          )}
          {item.path && (
            <p className="inspection-path">
              <code>{item.path}</code>
              {!service && directory && onDirectory && (
                <Button size="sm" onPress={() => onDirectory(directory)}>
                  {t('monitor:openDirectory')}
                </Button>
              )}
            </p>
          )}
          {service && (
            <ServiceActions
              workspace={workspace}
              target={target}
              service={item}
              onChanged={onChanged}
            />
          )}
        </>
      )}
      {service && events && (
        <>
          <strong>{t('monitor:scmEvents')}</strong>
          <ErrorNotice message={logs.error} />
          {logs.loading && <p role="status">{t('monitor:readingLogs')}</p>}
          {logs.report?.truncated && <p>{t('monitor:logOutputTruncated')}</p>}
          {logs.report?.items?.length === 0 && <p>{t('monitor:noWindowsRows')}</p>}
          {logs.report?.items?.map((entry, index) => (
            <p key={index}>
              {entry.time && new Date(entry.time).toLocaleString(currentLocale())} · {entry.id} ·{' '}
              {entry.message}
            </p>
          ))}
        </>
      )}
    </section>
  );
}

export default function WindowsInspection({
  workspace,
  target,
  environment,
  tab,
  initialOrder,
  onDirectory,
}: {
  workspace: string;
  target: string;
  environment: RemoteEnvironment;
  tab: 'services' | 'ports' | 'processes';
  initialOrder: string;
  onDirectory?(path: string): void;
}) {
  useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [order, setOrder] = useState(initialOrder);
  const [selected, setSelected] = useState<WindowsRecord>();
  const [revision, setRevision] = useState(0);
  const service = tab === 'services',
    ports = tab === 'ports';
  const { report, error, loading } = useInspection(
    workspace,
    service ? 'service_list' : ports ? 'port_list' : 'process_list',
    revision,
    ports ? '' : filter,
    '',
    0,
    order,
  );
  const rows = (report?.items || []).filter(
    (row) =>
      !ports ||
      [row.host, row.port, row.pid, row.protocol]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  function refresh() {
    setSelected(undefined);
    setFilter(search);
    setRevision((v) => v + 1);
  }
  return (
    <>
      <form
        className="inspection-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          refresh();
        }}
      >
        {tab === 'processes' && (
          <SelectControl
            value={order}
            aria-label={t('monitor:processSorting')}
            onChange={(e) => {
              setOrder(e.target.value);
              setSelected(undefined);
            }}
          >
            <option value="cpu">{t('monitor:sortByCPU')}</option>
            <option value="memory">{t('monitor:sortByMemory')}</option>
          </SelectControl>
        )}
        <input
          value={search}
          maxLength={256}
          aria-label={t('monitor:windowsFilter')}
          placeholder={t(ports ? 'monitor:portAddressOrProcess' : 'monitor:windowsFilter')}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button size="sm" type="submit" isLoading={loading}>
          {t('monitor:refresh')}
        </Button>
      </form>
      <ErrorNotice message={error} />
      {report?.truncated && (
        <p className="muted" role="status">
          {t('monitor:windowsPartial')}
        </p>
      )}
      {report && rows.length === 0 && <p>{t('monitor:noWindowsRows')}</p>}
      {rows.length > 0 && (
        <div className="inspection-table-scroll">
          <table className="inspection-table">
            <thead>
              <tr>
                <th>
                  {t(
                    ports ? 'monitor:address' : service ? 'monitor:service' : 'monitor:processes2',
                  )}
                </th>
                <th>PID</th>
                <th>{ports ? t('monitor:protocol') : service ? t('monitor:state') : 'CPU'}</th>
                <th>
                  {t(ports ? 'monitor:state' : service ? 'monitor:startOnBoot' : 'monitor:memory')}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index} className={selected === row ? 'selected' : ''}>
                  <td>
                    {ports ? (
                      (row.host?.includes(':') ? '[' + row.host + ']' : row.host) + ':' + row.port
                    ) : (
                      <button className="session-tool" onClick={() => setSelected(row)}>
                        {row.name}
                      </button>
                    )}
                    {service && <div className="muted">{row.display_name}</div>}
                  </td>
                  <td>
                    {ports && row.pid > 0 ? (
                      <button className="session-tool" onClick={() => setSelected(row)}>
                        {row.pid}
                      </button>
                    ) : (
                      row.pid
                    )}
                  </td>
                  <td>
                    {ports ? row.protocol?.toUpperCase() : service ? row.state : percent(row.cpu)}
                  </td>
                  <td>{ports ? row.state : service ? row.start_mode : bytes(row.rss)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <WindowsDetails
          key={service ? selected.name : selected.pid}
          workspace={workspace}
          target={target}
          row={selected}
          service={service}
          events={environment.events}
          onChanged={refresh}
          onDirectory={onDirectory}
        />
      )}
    </>
  );
}
