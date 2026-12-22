import { t as translate, currentLocale } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import AttachContext from '../ai/AttachContext';
import { Button } from '../../components/ui';
import {
  ListLinuxProcesses,
  ReadLinuxProcessDetails,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  LinuxProcess,
  LinuxProcessDetails,
  LinuxProcessList,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import ErrorNotice from '../../components/ErrorNotice';
import SelectControl from '../../components/SelectControl';
import Tooltip from '../../components/Tooltip';
import { bytes } from '../files/transferFormat';
import type { Navigation } from './LinuxInspectionDialog';

function ProcessDetails({
  workspace,
  process,
  onDirectory,
  onService,
  onAttached,
}: { workspace: string; process: LinuxProcess } & Navigation) {
  useTranslation();
  const [details, setDetails] = useState<LinuxProcessDetails>();
  const [error, setError] = useMessageState('');
  useEffect(() => {
    let ended = false;
    const request = ReadLinuxProcessDetails(workspace, process.pid);
    request
      .then((value) => {
        if (!ended) setDetails(value);
      })
      .catch((e) => {
        if (!ended) setError(e);
      });
    return () => {
      ended = true;
      request.cancel();
    };
  }, [workspace, process.pid, setError]);
  return (
    <section
      className="inspection-detail"
      aria-label={translate('monitor:processDetails', { value1: process.pid })}
    >
      <div className="session-status">
        PID {process.pid} {translate('monitor:parentProcess')}
        {process.parent} · {process.user} {translate('monitor:runningFor')}
        {process.elapsed}
        <AttachContext
          label={translate('monitor:processDetails', { value1: process.pid })}
          read={() => JSON.stringify({ process, details }, null, 2)}
          afterAttach={onAttached}
        />
      </div>
      <pre className="inspection-command">{process.command}</pre>
      <ErrorNotice message={error} />
      {!details && !error && (
        <p role="status" className="muted">
          {translate('monitor:readingProcessDetails')}
        </p>
      )}
      {details && (
        <>
          {details.executable && (
            <p className="file-path">
              {translate('monitor:executable')}
              {details.executable}
            </p>
          )}
          {details.directory && (
            <div className="inspection-path">
              <span className="file-path">
                {translate('monitor:workingDirectory')}
                {details.directory}
              </span>
              {onDirectory && details.directory.startsWith('/') && (
                <Button size="sm" variant="light" onPress={() => onDirectory(details.directory)}>
                  {translate('monitor:openDirectory')}
                </Button>
              )}
            </div>
          )}
          {details.service && (
            <Button size="sm" variant="light" onPress={() => onService(details.service)}>
              {translate('monitor:viewService')}
              {details.service}
            </Button>
          )}
          {(details.errors || []).map((message, index) => (
            <p key={index} role="status" className="error">
              {message}
            </p>
          ))}
        </>
      )}
    </section>
  );
}

export default function ProcessInspection({
  workspace,
  initialOrder,
  ...navigation
}: { workspace: string; initialOrder: 'cpu' | 'memory' } & Navigation) {
  useTranslation();
  const [order, setOrder] = useState(initialOrder);
  const [filter, setFilter] = useState('');
  const [revision, setRevision] = useState(0);
  const [list, setList] = useState<LinuxProcessList>();
  const [selected, setSelected] = useState<LinuxProcess>();
  const [error, setError] = useMessageState('');
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let ended = false;
    setBusy(true);
    setError('');
    setList(undefined);
    setSelected(undefined);
    const request = ListLinuxProcesses(workspace, order);
    request
      .then((value) => {
        if (!ended) setList(value);
      })
      .catch((e) => {
        if (!ended) setError(e);
      })
      .finally(() => {
        if (!ended) setBusy(false);
      });
    return () => {
      ended = true;
      request.cancel();
    };
  }, [workspace, order, revision, setError]);
  const query = filter.toLowerCase();
  const items = (list?.items || []).filter((process) =>
    `${process.pid} ${process.user} ${process.command}`.toLowerCase().includes(query),
  );
  return (
    <>
      <div className="inspection-toolbar">
        <SelectControl
          aria-label={translate('monitor:processSorting')}
          value={order}
          onChange={(event) => setOrder(event.target.value as 'cpu' | 'memory')}
        >
          <option value="cpu">{translate('monitor:sortByCPU')}</option>
          <option value="memory">{translate('monitor:sortByMemory')}</option>
        </SelectControl>
        <input
          aria-label={translate('monitor:filterProcessesAlreadyRead')}
          placeholder={translate('monitor:filterProcessesAlreadyRead')}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          maxLength={256}
        />
        <Button
          size="sm"
          variant="light"
          isLoading={busy}
          onPress={() => setRevision((value) => value + 1)}
        >
          {translate('monitor:refresh')}
        </Button>
      </div>
      <ErrorNotice message={error} />
      {list?.warning && (
        <p role="status" className="error">
          {list.warning}
        </p>
      )}
      {list && (
        <div className="session-status" role="status">
          {items.length} / {list.items?.length || 0} {translate('monitor:processes')}
          {new Date(list.time).toLocaleTimeString(currentLocale())}
          {list.truncated && translate('monitor:resultsTruncatedChangeSortingToViewOtherHigh')}
        </div>
      )}
      <div className="inspection-table-scroll">
        <table className="inspection-table inspection-processes">
          <thead>
            <tr>
              <th>PID</th>
              <th>{translate('monitor:user')}</th>
              <th>
                <Tooltip content={translate('monitor:averageCPUUsageOverTheProcessLifetimeFrom')}>
                  <span>CPU %</span>
                </Tooltip>
              </th>
              <th>{translate('monitor:memory')}</th>
              <th>{translate('monitor:commandLine')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((process) => (
              <tr key={process.pid} className={selected?.pid === process.pid ? 'selected' : ''}>
                <td>
                  <button
                    className="inspection-pick"
                    aria-label={translate('monitor:viewProcess', { value1: process.pid })}
                    aria-pressed={selected?.pid === process.pid}
                    onClick={() => setSelected(process)}
                  >
                    {process.pid}
                  </button>
                </td>
                <td>{process.user}</td>
                <td>{process.cpu.toFixed(1)}</td>
                <td>
                  <Tooltip
                    content={translate('monitor:physicalMemoryUsage', {
                      value1: process.memory.toFixed(1),
                    })}
                  >
                    <span>{bytes(process.rss)}</span>
                  </Tooltip>
                </td>
                <td>
                  <button
                    className="inspection-process-command"
                    aria-label={translate('monitor:viewProcessDetails', { value1: process.pid })}
                    onClick={() => setSelected(process)}
                  >
                    {process.command}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list && !items.length && (
        <p className="sidebar-empty">{translate('monitor:noMatchingProcesses')}</p>
      )}
      {selected && (
        <ProcessDetails
          key={`${workspace}:${revision}:${selected.pid}`}
          workspace={workspace}
          process={selected}
          {...navigation}
        />
      )}
    </>
  );
}
