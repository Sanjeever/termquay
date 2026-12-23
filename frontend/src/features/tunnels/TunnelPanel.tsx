import { t as translate } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { useTranslation } from 'react-i18next';
import { errorMessage, eventError } from '../../lib/errors.ts';
import SelectControl from '../../components/SelectControl';
import { useEffect, useRef, useState } from 'react';
import { Button, ModalContent } from '../../components/ui';
import Modal from '../../components/Modal';
import { Title } from '@radix-ui/react-dialog';
import {
  StartTunnel,
  ListTunnels,
  CloseTunnel,
  GetTunnelPresets,
  SaveTunnelPreset,
  DeleteTunnelPreset,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type {
  Tunnel,
  TunnelPreset,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import type { ForwardSpec } from '../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models';
import { Browser } from '@wailsio/runtime';
import ErrorNotice from '../../components/ErrorNotice';
import Icon from '../../components/Icon';
import IconAction from '../../components/IconAction';
import { ArrowRight, Play } from 'lucide-react';
export default function TunnelPanel({
  id,
  visible,
  connectionID,
  target,
  onClose,
  onCountChange,
}: {
  id: string;
  visible: boolean;
  connectionID: string;
  target: string;
  onClose?: () => void;
  onCountChange?: (count: number) => void;
}) {
  useTranslation();
  const [spec, setSpec] = useState<ForwardSpec>({
    kind: 'local',
    bind_host: '127.0.0.1',
    bind_port: 0,
    target_host: '127.0.0.1',
    target_port: 22,
    allow_public: false,
  });
  const [items, setItems] = useState<Tunnel[]>([]);
  const [error, setError] = useMessageState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const listenInput = useRef<HTMLInputElement>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  const request = useRef<ReturnType<typeof StartTunnel>>();
  const [presets, setPresets] = useState<TunnelPreset[]>([]);
  const [name, setName] = useState('');
  const [autoStart, setAutoStart] = useState(false);
  const [listError, setListError] = useMessageState('');
  const [listErrorDismissed, setListErrorDismissed] = useState(false);
  const [retry, setRetry] = useState(0);
  const cancelled = useRef(false);
  const remote = spec.kind === 'remote';
  const bindAddress = `${spec.bind_host.includes(':') ? `[${spec.bind_host}]` : spec.bind_host}:${spec.bind_port || translate('tunnels:automaticPort')}`;
  const destination = `${spec.target_host.includes(':') ? `[${spec.target_host}]` : spec.target_host}:${spec.target_port}`;
  useEffect(() => {
    onCountChange?.(
      items.filter((item) => ['starting', 'running'].includes(item.info.state)).length,
    );
  }, [items, onCountChange]);
  useEffect(() => {
    if (visible) (editing ? listenInput : newButton).current?.focus();
  }, [editing, visible]);
  useEffect(() => {
    if (!connectionID) return;
    let ended = false;
    const operations = new Set<ReturnType<typeof StartTunnel>>();
    async function load() {
      try {
        const values = (await GetTunnelPresets(connectionID)) || [];
        if (ended) return;
        setPresets(values);
        for (const preset of values.filter((value) => value.auto_start)) {
          if (ended) return;
          const operation = StartTunnel(id, preset.spec);
          operations.add(operation);
          try {
            await operation;
          } catch (e) {
            if (!ended)
              setError((previous) =>
                [previous, `${preset.name}：${errorMessage(e)}`].filter(Boolean).join('\n'),
              );
          } finally {
            operations.delete(operation);
          }
        }
        if (!ended) setItems((await ListTunnels(id)) || []);
      } catch (e) {
        if (!ended) setError(e);
      }
    }
    void load();
    return () => {
      ended = true;
      operations.forEach((operation) => operation.cancel());
    };
  }, [id, connectionID, setError]);
  async function savePreset() {
    setBusy(true);
    try {
      await SaveTunnelPreset({ name, connection_id: connectionID, spec, auto_start: autoStart });
      setPresets((await GetTunnelPresets(connectionID)) || []);
      setError('');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  function openWeb(address: string, secure = false) {
    const url = new URL(`${secure ? 'https' : 'http'}://${address}`);
    if (['0.0.0.0', '[::]'].includes(url.hostname)) url.hostname = '127.0.0.1';
    Browser.OpenURL(url.toString()).catch((e) => setError(e));
  }
  useEffect(() => {
    let ended = false;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const values = await ListTunnels(id);
        if (!ended) {
          setItems(values || []);
          setListError('');
          setListErrorDismissed(false);
        }
      } catch (e) {
        if (!ended) setListError(e);
      } finally {
        if (!ended && visible) timer = setTimeout(load, 1000);
      }
    }
    if (visible) void load();
    return () => {
      ended = true;
      clearTimeout(timer);
    };
  }, [id, visible, retry, setListError]);
  useEffect(
    () => () => {
      const operation = request.current;
      request.current = undefined;
      operation?.cancel();
    },
    [id],
  );
  const content = (
    <section className="tunnel-panel" aria-label={translate('tunnels:portForwarding')}>
      <header className="tunnel-heading">
        {editing && (
          <IconAction
            icon="back"
            label={translate('tunnels:backToList')}
            onPress={() => setEditing(false)}
          />
        )}
        <Icon name="tunnel" />
        {onClose ? (
          <Title asChild>
            <h2>{translate('tunnels:portForwarding')}</h2>
          </Title>
        ) : (
          <h2>{translate('tunnels:portForwarding')}</h2>
        )}
        {!editing && (
          <IconAction
            ref={newButton}
            icon="plus"
            color="primary"
            variant="solid"
            label={translate('tunnels:new')}
            onPress={() => setEditing(true)}
          />
        )}
        {onClose && (
          <IconAction
            icon="close"
            variant="light"
            label={translate('tunnels:closePanel')}
            onPress={onClose}
          />
        )}
      </header>
      <div hidden={!editing}>
        {connectionID && (
          <details className="tunnel-preset-options">
            <summary>{translate('tunnels:tunnelPresets')}</summary>
            <div className="tunnel-presets">
              <SelectControl
                aria-label={translate('tunnels:tunnelPresets')}
                value=""
                disabled={busy}
                onChange={(e) => {
                  const preset = presets.find((p) => p.name === e.target.value);
                  if (preset) {
                    setSpec(preset.spec);
                    setName(preset.name);
                    setAutoStart(preset.auto_start);
                  }
                }}
              >
                <option value="">{translate('tunnels:selectTunnelPreset')}</option>
                {presets.map((p) => (
                  <option key={p.name}>{p.name}</option>
                ))}
              </SelectControl>
              <input
                aria-label={translate('tunnels:tunnelPresetName')}
                placeholder={translate('tunnels:presetName')}
                maxLength={128}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={busy}
              />
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={autoStart}
                  onChange={(e) => setAutoStart(e.target.checked)}
                  disabled={busy}
                />
                {translate('tunnels:startAfterConnecting')}
              </label>
              <IconAction
                icon="save"
                label={translate('tunnels:savePreset')}
                isDisabled={busy || !name.trim()}
                onPress={() => void savePreset()}
              />
              <IconAction
                icon="delete"
                color="danger"
                label={translate('tunnels:delete')}
                isDisabled={busy || !presets.some((p) => p.name === name)}
                onPress={async () => {
                  setBusy(true);
                  try {
                    await DeleteTunnelPreset(connectionID, name);
                    setPresets((await GetTunnelPresets(connectionID)) || []);
                    setName('');
                  } catch (e) {
                    setError(e);
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </div>
          </details>
        )}
        <details className="tunnel-route-details">
          <summary aria-label={translate('tunnels:forwardingRoute')}>
            <span className="tunnel-route-summary">
              <span>
                {translate(remote ? 'tunnels:sSHHost' : 'tunnels:thisComputer')} · {bindAddress}
              </span>
              <ArrowRight size={14} aria-hidden />
              <span>{spec.kind === 'dynamic' ? 'SOCKS5' : destination}</span>
            </span>
          </summary>
          <ol className="tunnel-route" aria-label={translate('tunnels:forwardingRoute')}>
            <li>
              <span>{translate(remote ? 'tunnels:sSHHost' : 'tunnels:thisComputer')}</span>
              {remote && <small>{target}</small>}
              <strong>{bindAddress}</strong>
              <small>{translate('tunnels:listensHere')}</small>
            </li>
            <li className="tunnel-route-link" aria-hidden="true">
              →
            </li>
            <li>
              <span>{translate(remote ? 'tunnels:thisComputer' : 'tunnels:sSHHost')}</span>
              {!remote && <strong>{target}</strong>}
              <small>{translate('tunnels:encryptedTunnel')}</small>
            </li>
            <li className="tunnel-route-link" aria-hidden="true">
              →
            </li>
            <li>
              <span>
                {translate(
                  remote ? 'tunnels:destinationFromComputer' : 'tunnels:destinationFromServer',
                )}
              </span>
              <strong>
                {spec.kind === 'dynamic' ? translate('tunnels:socksDestination') : destination}
              </strong>
            </li>
          </ol>
        </details>
        <form
          className="tunnel-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            cancelled.current = false;
            const operation = StartTunnel(id, spec);
            request.current = operation;
            try {
              await operation;
              setItems((await ListTunnels(id)) || []);
              setEditing(false);
            } catch (e) {
              if (!cancelled.current && request.current === operation) setError(e);
            } finally {
              if (request.current === operation) {
                request.current = undefined;
                setBusy(false);
              }
            }
          }}
        >
          <fieldset className="tunnel-types" disabled={busy}>
            <legend className="sr-only">{translate('tunnels:forwardingType')}</legend>
            {(['local', 'remote', 'dynamic'] as const).map((kind) => (
              <label key={kind}>
                <input
                  type="radio"
                  className="sr-only"
                  name="forwarding-type"
                  checked={spec.kind === kind}
                  onChange={() => setSpec({ ...spec, kind })}
                />
                {translate(kind === 'dynamic' ? 'tunnels:dynamicSOCKS5' : `tunnels:${kind}`)}
              </label>
            ))}
          </fieldset>
          <label>
            {translate(remote ? 'tunnels:listenOnServer' : 'tunnels:listenOnComputer')}
            <input
              ref={listenInput}
              aria-label={translate('tunnels:listenIP')}
              value={spec.bind_host}
              disabled={busy}
              onChange={(e) => setSpec({ ...spec, bind_host: e.target.value })}
            />
          </label>
          <label>
            {translate('tunnels:listenPort0ForAutomatic')}
            <input
              aria-label={translate('tunnels:listenPort')}
              type="number"
              min={0}
              max={65535}
              value={spec.bind_port}
              disabled={busy}
              onChange={(e) => setSpec({ ...spec, bind_port: Number(e.target.value) })}
            />
          </label>
          {spec.kind !== 'dynamic' && (
            <>
              <label>
                {translate(
                  remote ? 'tunnels:destinationFromComputer' : 'tunnels:destinationFromServer',
                )}
                <input
                  aria-label={translate('tunnels:forwardDestinationHost')}
                  required
                  value={spec.target_host}
                  disabled={busy}
                  onChange={(e) => setSpec({ ...spec, target_host: e.target.value })}
                />
              </label>
              <label>
                {translate('tunnels:destinationPort')}
                <input
                  aria-label={translate('tunnels:forwardDestinationPort')}
                  type="number"
                  min={1}
                  max={65535}
                  required
                  value={spec.target_port}
                  disabled={busy}
                  onChange={(e) => setSpec({ ...spec, target_port: Number(e.target.value) })}
                />
              </label>
            </>
          )}
          <details className="tunnel-advanced">
            <summary>{translate('tunnels:advanced')}</summary>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={spec.allow_public}
                disabled={busy}
                onChange={(e) => setSpec({ ...spec, allow_public: e.target.checked })}
              />
              {translate('tunnels:allowNonLoopbackListenersExposingForwardingToThe')}
            </label>
          </details>
          <div className="tunnel-actions">
            <Button type="submit" color="primary" isDisabled={busy}>
              <Play size={14} aria-hidden />
              {translate('tunnels:startForwarding')}
            </Button>
            {busy && request.current && (
              <Button
                size="sm"
                variant="light"
                onPress={() => {
                  cancelled.current = true;
                  request.current?.cancel();
                }}
              >
                {translate('tunnels:cancelStartup')}
              </Button>
            )}
          </div>
        </form>
      </div>
      <ErrorNotice message={error} onDismiss={() => setError('')} />
      {!listErrorDismissed && (
        <ErrorNotice message={listError} onDismiss={() => setListErrorDismissed(true)}>
          <Button
            size="sm"
            variant="light"
            onPress={() => {
              setListErrorDismissed(false);
              setRetry((value) => value + 1);
            }}
          >
            {translate('tunnels:retryReading')}
          </Button>
        </ErrorNotice>
      )}
      {listError && listErrorDismissed && (
        <button className="session-tool error" onClick={() => setListErrorDismissed(false)}>
          {translate('tunnels:couldNotReadForwardingListViewDetails')}
        </button>
      )}
      {!editing && !items.length && !listError && !error && (
        <p className="tunnel-empty">{translate('tunnels:empty')}</p>
      )}
      {!editing &&
        items.map((t) => (
          <div className="tunnel-row" key={t.id} data-state={t.info.state}>
            <span>
              {t.spec.kind === 'dynamic'
                ? 'SOCKS5'
                : t.spec.kind === 'remote'
                  ? translate('tunnels:remote')
                  : translate('tunnels:local')}{' '}
              · <code>{t.info.address}</code>
              <small className="tunnel-destination">
                →{' '}
                {t.spec.kind === 'dynamic'
                  ? 'SOCKS5'
                  : `${t.spec.target_host.includes(':') ? `[${t.spec.target_host}]` : t.spec.target_host}:${t.spec.target_port}`}
              </small>
              <small className="tunnel-state">
                {
                  (
                    {
                      running: translate('tunnels:running'),
                      starting: translate('tunnels:starting'),
                      closing: translate('tunnels:closing'),
                      closed: translate('tunnels:closed'),
                    } as Record<string, string>
                  )[t.info.state]
                }{' '}
                · {t.info.active} {translate('tunnels:connections')}
              </small>
              {errorMessage(eventError(t.info)) && (
                <details className="error">
                  <summary>{translate('tunnels:connectionError')}</summary>
                  {errorMessage(eventError(t.info))}
                </details>
              )}
            </span>
            {t.info.state === 'running' && (
              <>
                <IconAction
                  icon="copy"
                  label={translate('tunnels:copyAddress')}
                  onPress={() => {
                    navigator.clipboard.writeText(t.info.address).catch((e) => setError(e));
                  }}
                />
                {t.spec.kind === 'local' && (
                  <>
                    <Button size="sm" variant="bordered" onPress={() => openWeb(t.info.address)}>
                      HTTP
                    </Button>
                    <Button
                      size="sm"
                      variant="bordered"
                      onPress={() => openWeb(t.info.address, true)}
                    >
                      HTTPS
                    </Button>
                  </>
                )}
              </>
            )}
            <IconAction
              icon={t.info.state === 'closed' ? 'delete' : 'stop'}
              color="danger"
              label={
                t.info.state === 'closed' ? translate('tunnels:remove') : translate('tunnels:close')
              }
              onPress={async () => {
                try {
                  await CloseTunnel(t.id);
                  setItems((await ListTunnels(id)) || []);
                } catch (e) {
                  setError(e);
                }
              }}
            />
          </div>
        ))}
    </section>
  );
  if (!onClose) return content;
  return (
    <Modal isOpen={visible} onClose={onClose} className="app-dialog tunnel-dock" hideCloseButton>
      <ModalContent>{content}</ModalContent>
    </Modal>
  );
}
