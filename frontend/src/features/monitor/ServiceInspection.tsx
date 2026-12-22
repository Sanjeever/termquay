import { eventError } from '../../lib/errors.ts';
import { t as translate, currentLocale } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui';
import {
  ChangeLinuxServiceState,
  ListLinuxServices,
  ReadLinuxServiceDetails,
  ReadLinuxServiceLog,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  LinuxServiceDetails,
  LinuxServiceList,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import type { CommandResult } from '../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models';
import ErrorNotice from '../../components/ErrorNotice';
import Tooltip from '../../components/Tooltip';
import type { Navigation } from './LinuxInspectionDialog';

const serviceProperties = () =>
  [
    ['Description', translate('monitor:description')],
    ['LoadState', translate('monitor:loadState')],
    ['ActiveState', translate('monitor:activeState')],
    ['SubState', translate('monitor:substate')],
    ['UnitFileState', translate('monitor:startOnBoot')],
    ['Result', translate('monitor:result')],
    ['MainPID', translate('monitor:mainProcess')],
    ['ExecMainStatus', translate('monitor:exitStatus')],
    ['ExecMainStartTimestamp', translate('monitor:startedAt')],
    ['User', translate('monitor:runAsUser')],
  ] as const;
const serviceActions = {
  get start() {
    return translate('monitor:start');
  },
  get stop() {
    return translate('monitor:stop');
  },
  get restart() {
    return translate('monitor:restart');
  },
  get reload() {
    return translate('monitor:reload');
  },
  get enable() {
    return translate('monitor:enableOnBoot');
  },
  get disable() {
    return translate('monitor:disableOnBoot');
  },
} as const;

function ServiceDetails({
  workspace,
  unit,
  onDirectory,
  onFile,
  onChanged,
}: { workspace: string; unit: string; onChanged(): void } & Navigation) {
  useTranslation();
  const [details, setDetails] = useState<LinuxServiceDetails>();
  const [log, setLog] = useState<CommandResult>();
  const [error, setError] = useMessageState('');
  const [logError, setLogError] = useMessageState('');
  const [revision, setRevision] = useState(0);
  const [action, setAction] = useState<keyof typeof serviceActions>();
  const [changing, setChanging] = useState(false);
  const [actionError, setActionError] = useMessageState('');
  const mutation = useRef<ReturnType<typeof ChangeLinuxServiceState>>();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      mutation.current?.cancel();
    };
  }, []);
  useEffect(() => {
    let ended = false;
    setDetails(undefined);
    setLog(undefined);
    setError('');
    setLogError('');
    const request = ReadLinuxServiceDetails(workspace, unit);
    const logs = ReadLinuxServiceLog(workspace, unit);
    request
      .then((value) => {
        if (!ended) setDetails(value);
      })
      .catch((e) => {
        if (!ended) setError(e);
      });
    logs
      .then((value) => {
        if (!ended) setLog(value);
      })
      .catch((e) => {
        if (!ended) setLogError(e);
      });
    return () => {
      ended = true;
      request.cancel();
      logs.cancel();
    };
  }, [workspace, unit, revision, setError, setLogError]);
  async function changeState() {
    if (!action || mutation.current) return;
    setChanging(true);
    setActionError('');
    const request = ChangeLinuxServiceState(workspace, unit, action);
    mutation.current = request;
    try {
      const result = await request;
      if (!mounted.current) return;
      setAction(undefined);
      if (result.error || result.exit_code !== 0)
        setActionError(
          `${eventError(result) || result.stderr.trim() || uiMessage('monitor:serviceOperationFailedExitCode', { value1: result.exit_code })}${result.exit_code < 0 ? uiMessage('monitor:remoteStateUnknownVerifyServiceStateDoNot') : ''}${result.truncated ? uiMessage('monitor:outputTruncated') : ''}`,
        );
      else if (result.stderr.trim()) setActionError(result.stderr.trim());
    } catch (e) {
      if (mounted.current) {
        setAction(undefined);
        setActionError(uiMessage('monitor:refreshToVerifyServiceState', { value1: e }));
      }
    } finally {
      mutation.current = undefined;
      if (mounted.current) {
        setChanging(false);
        setRevision((value) => value + 1);
        onChanged();
      }
    }
  }
  const properties = details?.properties || {};
  return (
    <section
      className="inspection-detail"
      aria-label={translate('monitor:details', { value1: unit })}
    >
      <div className="inspection-toolbar">
        <strong>{unit}</strong>
        <Button
          size="sm"
          variant="light"
          isDisabled={changing}
          onPress={() => setRevision((value) => value + 1)}
        >
          {translate('monitor:refreshDetailsAndLogs')}
        </Button>
      </div>
      {details && (
        <div className="button-row">
          {(Object.keys(serviceActions) as (keyof typeof serviceActions)[]).map((value) => (
            <Button
              key={value}
              size="sm"
              variant="light"
              isDisabled={changing || (value === 'reload' && properties.CanReload !== 'yes')}
              onPress={() => {
                setAction(value);
                setActionError('');
              }}
            >
              {serviceActions[value]}
            </Button>
          ))}
        </div>
      )}
      {action && details && (
        <section
          className="inspection-detail"
          aria-label={translate('monitor:confirmServiceOperation')}
        >
          <p>
            {details.target} · {unit} · {serviceActions[action]}
          </p>
          <code>
            systemctl {action} -- '{unit}'
          </code>
          <div className="button-row">
            <Button
              size="sm"
              variant="light"
              isDisabled={changing}
              onPress={() => setAction(undefined)}
            >
              {translate('monitor:cancel')}
            </Button>
            <Button
              size="sm"
              color="danger"
              isLoading={changing}
              onPress={() => void changeState()}
            >
              {translate('monitor:confirmExecution')}
            </Button>
          </div>
        </section>
      )}
      <ErrorNotice message={actionError} />
      <ErrorNotice message={error} />
      {details?.warning && (
        <p className="error" role="status">
          {details.warning}
        </p>
      )}
      {!details && !error && (
        <p role="status" className="muted">
          {translate('monitor:readingServiceDetails')}
        </p>
      )}
      {details && (
        <>
          <dl className="inspection-properties">
            {serviceProperties()
              .filter(([key]) => properties[key] !== '')
              .map(([key, label]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{properties[key] || '—'}</dd>
                </div>
              ))}
          </dl>
          {properties.FragmentPath && (
            <div className="inspection-path">
              <span className="file-path">{properties.FragmentPath}</span>
              {onFile && properties.FragmentPath.startsWith('/') && (
                <Button
                  size="sm"
                  variant="light"
                  onPress={() => {
                    void onFile(properties.FragmentPath!).catch((e) => setError(e));
                  }}
                >
                  {translate('monitor:openServiceFile')}
                </Button>
              )}
            </div>
          )}
          {properties.WorkingDirectory && (
            <div className="inspection-path">
              <span className="file-path">{properties.WorkingDirectory}</span>
              {onDirectory && properties.WorkingDirectory.startsWith('/') && (
                <Button
                  size="sm"
                  variant="light"
                  onPress={() => onDirectory(properties.WorkingDirectory!)}
                >
                  {translate('monitor:openWorkingDirectory')}
                </Button>
              )}
            </div>
          )}
        </>
      )}
      <details className="inspection-journal" open>
        <summary>{translate('monitor:recentLogs')}</summary>
        <ErrorNotice message={logError} />
        {!log && !logError && (
          <p role="status" className="muted">
            {translate('monitor:readingLogs')}
          </p>
        )}
        {log?.stderr && (
          <p className="error" role="status">
            {log.stderr}
          </p>
        )}
        {log && <pre className="remote-log-content">{log.stdout}</pre>}
        {log?.truncated && (
          <p className="error" role="status">
            {translate('monitor:logOutputTruncated')}
          </p>
        )}
      </details>
    </section>
  );
}

export default function ServiceInspection({
  workspace,
  initialUnit,
  ...navigation
}: { workspace: string; initialUnit: string } & Navigation) {
  useTranslation();
  const [filter, setFilter] = useState(initialUnit);
  const [query, setQuery] = useState(initialUnit);
  const [revision, setRevision] = useState(0);
  const [list, setList] = useState<LinuxServiceList>();
  const [selected, setSelected] = useState(initialUnit);
  const [error, setError] = useMessageState('');
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let ended = false;
    setBusy(true);
    setError('');
    setList(undefined);
    const request = ListLinuxServices(workspace, query);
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
  }, [workspace, query, revision, setError]);
  return (
    <>
      <form
        className="inspection-toolbar"
        onSubmit={(event) => {
          event.preventDefault();
          setSelected('');
          setQuery(filter);
          setRevision((value) => value + 1);
        }}
      >
        <input
          aria-label={translate('monitor:filterByServiceNameWildcardsSupported')}
          placeholder={translate('monitor:serviceNameWildcardsSupported')}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          maxLength={256}
        />
        <Button size="sm" type="submit" variant="light" isLoading={busy}>
          {translate('monitor:refresh')}
        </Button>
      </form>
      <ErrorNotice message={error} />
      {list?.warning && (
        <p className="error" role="status">
          {list.warning}
        </p>
      )}
      {list && (
        <div className="session-status" role="status">
          {list.items?.length || 0} {translate('monitor:loadedServices')}
          {new Date(list.time).toLocaleTimeString(currentLocale())}
          {list.truncated && translate('monitor:resultsTruncatedNarrowTheFilter')}
        </div>
      )}
      <div className="inspection-table-scroll">
        <table className="inspection-table inspection-services">
          <thead>
            <tr>
              <th>{translate('monitor:service')}</th>
              <th>{translate('monitor:activeState')}</th>
              <th>{translate('monitor:description')}</th>
            </tr>
          </thead>
          <tbody>
            {(list?.items || []).map((service) => (
              <tr key={service.unit} className={selected === service.unit ? 'selected' : ''}>
                <td>
                  <Tooltip content={service.unit}>
                    <button
                      className="inspection-pick"
                      aria-label={translate('monitor:viewService2', { value1: service.unit })}
                      aria-pressed={selected === service.unit}
                      onClick={() => setSelected(service.unit)}
                    >
                      {service.unit}
                    </button>
                  </Tooltip>
                </td>
                <td className={service.active === 'failed' ? 'error' : ''}>{service.active}</td>
                <td>
                  <span className="inspection-description">{service.description}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list && !list.items?.length && (
        <p className="sidebar-empty">{translate('monitor:noMatchingLoadedServices')}</p>
      )}
      {selected && (
        <ServiceDetails
          key={`${workspace}:${selected}`}
          workspace={workspace}
          unit={selected}
          onChanged={() => setRevision((value) => value + 1)}
          {...navigation}
        />
      )}
    </>
  );
}
