import type { RDPViewProps, RDPHandle } from './RDPView';
import { useTranslation } from 'react-i18next';
import { connectionStateLabel } from '../../i18n/connectionState';
import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { useMessageState } from '../../i18n/useMessageState.ts';
import { eventError } from '../../lib/errors';
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Events } from '@wailsio/runtime';
import type { IronError, UserInteraction } from '@devolutions/iron-remote-desktop';
import { desktopGeometry, routeMacCommand } from './desktopInput';
import { CloseRDP } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
let initialization: Promise<typeof import('@devolutions/iron-remote-desktop-rdp')> | undefined;

function initialize() {
  initialization ??= import('@devolutions/iron-remote-desktop-rdp')
    .then(async (module) => {
      await module.init('OFF');
      return module;
    })
    .catch((error) => {
      initialization = undefined;
      throw error;
    });
  return initialization;
}

function detail(error: unknown) {
  const iron = error as Partial<IronError> | null;
  const message = typeof iron?.backtrace === 'function' ? iron.backtrace() : String(error);
  return message.replace(/(wss?:\/\/[^/\s]+)\/rdp\/[^\s)'"`]+/g, translate('rdp:1RdpSession'));
}

export default function useRDPDesktop(props: RDPViewProps, ref: React.ForwardedRef<RDPHandle>) {
  const {
    grant,
    target,
    environment,
    visible,
    failure,
    busy,
    pending = false,
    onRetry,
    onEdit,
    onState,
    options,
    onResolution,
  } = props;
  useTranslation();
  const view = useRef<HTMLDivElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const ui = useRef<UserInteraction>();
  const [error, setError] = useMessageState('');
  const [actionError, setActionError] = useState<{ source: string; message: unknown }>();
  function actionFailed(source: string, error: unknown) {
    setActionError({ source, message: error });
  }
  function actionSucceeded(source: string) {
    setActionError((previous) => (previous?.source === source ? undefined : previous));
  }
  const [status, setStatus] = useState('loading');
  const [clipboard, setClipboard] = useState(options.clipboard);
  const [activeClipboard, setActiveClipboard] = useState(false);
  const [resolution, setResolution] = useState(options.resolution);
  const [scale, setScale] = useState<'fit' | 'real'>('fit');
  const [keyboardTarget, setKeyboardTarget] = useState<'local' | 'remote'>('local');
  const mac = /Mac/.test(navigator.platform);
  const [highDensity, setHighDensity] = useState(mac);
  const [fullscreen, setFullscreen] = useState(false);
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  useEffect(() => {
    setClipboard(options.clipboard);
    setResolution(options.resolution);
  }, [options]);
  useEffect(() => {
    const changed = () => {
      const full = document.fullscreenElement === view.current;
      setFullscreen(full);
      setToolbarCollapsed(full);
      focusDesktop();
    };
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  const stateCallback = useRef(onState);
  stateCallback.current = onState;
  function focusDesktop() {
    container.current
      ?.querySelector('iron-remote-desktop')
      ?.shadowRoot?.querySelector<HTMLCanvasElement>('canvas')
      ?.focus();
  }
  /* oxlint-disable react/exhaustive-deps -- Grant identity defines this readiness promise lifetime. */
  const ready = useMemo(() => {
    let resolve!: (value: UserInteraction) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<UserInteraction>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    let stop!: (reason: unknown) => void;
    const stopped = new Promise<never>((_, no) => {
      stop = no;
    });
    void promise.catch(() => {});
    void stopped.catch(() => {});
    return {
      promise,
      resolve,
      reject,
      stopped,
      stop,
      ended: false,
      disposed: false,
      running: false,
      error: undefined as unknown,
    };
  }, [grant?.id]);
  /* oxlint-enable react/exhaustive-deps */

  useEffect(() => {
    stateCallback.current(
      !grant
        ? pending
          ? 'connecting'
          : failure
            ? 'disconnected'
            : 'not-connected'
        : status === 'connected' && ready.running
          ? 'connected'
          : ready.ended || failure
            ? 'disconnected'
            : 'connecting',
    );
  }, [status, failure, pending, grant, ready.ended, ready.running]);

  const shutdown = useCallback(() => {
    const api = ui.current;
    ui.current = undefined;
    if (!ready.running) return '';
    ready.running = false;
    try {
      api?.shutdown();
      return '';
    } catch (e) {
      return uiMessage('rdp:couldNotCloseDesktop', { value1: detail(e) });
    }
  }, [ready]);

  const finish = useCallback(
    (status: string, detailMessage: unknown = '') => {
      if (ready.ended || ready.disposed) return;
      ready.ended = true;
      ready.error = detailMessage;
      const reason = detailMessage || new Error(connectionStateLabel(status));
      ready.stop(reason);
      ready.reject(reason);
      const closingError = shutdown();
      setStatus(status);
      setError([detailMessage, closingError].filter(Boolean));
      if (grant)
        void CloseRDP(grant.id).catch((e) => {
          if (!ready.disposed)
            setError((previous) =>
              [previous, uiMessage('rdp:couldNotCloseConnection', { value1: detail(e) })].filter(
                Boolean,
              ),
            );
        });
    },
    [ready, shutdown, setError, grant],
  );

  useImperativeHandle(
    ref,
    () => ({
      async connect(username, password, domain) {
        if (!grant) throw uiMessage('rdp:rDPAccessNotAuthorizedYet');
        const timer = setTimeout(
          () => finish('timeout', uiMessage('rdp:timedOutWaitingForRDPAuthenticationAndDesktop')),
          30000,
        );
        try {
          const api = await Promise.race([ready.promise, ready.stopped]);
          const backend = await initialize();
          if (ready.ended || ready.disposed) throw uiMessage('rdp:connectionCanceled');
          setStatus('connecting');
          api.setEnableClipboard(options.clipboard);
          setActiveClipboard(options.clipboard);
          const [width, height] =
            options.resolution === 'dynamic'
              ? [1280, 800]
              : options.resolution.split('x').map(Number);
          const config = api
            .configBuilder()
            .withUsername(username)
            .withPassword(password)
            .withServerDomain(domain)
            .withDestination(grant.destination)
            .withProxyAddress(grant.proxy_url)
            .withAuthToken(grant.token)
            .withDesktopSize({ width, height })
            .withExtension(backend.enableCredssp(true))
            .withExtension(backend.displayControl(true))
            .build();
          const session = await Promise.race([
            api.connect(config).then((result) => {
              if (ready.ended || ready.disposed) {
                api.shutdown();
                throw uiMessage('rdp:connectionCanceled');
              }
              return result;
            }),
            ready.stopped,
          ]);
          api.setKeyboardUnicodeMode(true);
          setStatus('connected');
          ready.running = true;
          void session.run().then(
            () => {
              ready.running = false;
              finish('disconnected');
            },
            (e) => {
              ready.running = false;
              finish('interrupted', detail(e));
            },
          );
        } catch (e) {
          const message = ready.error || detail(e);
          finish('failed', message);
          throw typeof message === 'string' ? new Error(message) : message;
        } finally {
          clearTimeout(timer);
          password = '';
        }
      },
      cancel: () => finish('canceled'),
      focus: focusDesktop,
      options: () => ({ clipboard, resolution, client: options.client, gateway: options.gateway }),
    }),
    [grant, ready, options, clipboard, resolution, finish],
  );

  useEffect(() => {
    if (!grant) return;
    let desktop: HTMLElement | undefined;
    const timer = setTimeout(
      () => finish('load-failed', uiMessage('rdp:desktopComponentReadinessTimedOut')),
      15000,
    );
    setStatus('loading');
    setError('');
    void (async () => {
      try {
        const module = await initialize();
        await import('@devolutions/iron-remote-desktop');
        if (ready.disposed || ready.ended) return;
        desktop = document.createElement('iron-remote-desktop');
        Object.assign(desktop, { module: module.Backend });
        desktop.setAttribute('verbose', 'false');
        desktop.setAttribute('scale', 'fit');
        desktop.tabIndex = 0;
        desktop.style.cssText = 'display:flex;width:100%;height:100%;';
        desktop.addEventListener(
          'ready',
          (event) => {
            if (ready.disposed || ready.ended) return;
            ui.current = (
              event as CustomEvent<{ irgUserInteraction: UserInteraction }>
            ).detail.irgUserInteraction;
            ui.current.setEnableClipboard(false);
            ui.current.setEnableAutoClipboard(false);
          },
          { once: true },
        );
        desktop.addEventListener(
          'clipboard-ready',
          () => {
            if (ready.disposed || ready.ended || !ui.current) return;
            clearTimeout(timer);
            setStatus('ready');
            ready.resolve(ui.current);
          },
          { once: true },
        );
        container.current!.appendChild(desktop);
      } catch (e) {
        finish('load-failed', detail(e));
      }
    })();
    const unsubscribe = Events.On('rdp:error', (event) => {
      const data = event.data as { id: string; error: string };
      if (data.id === grant.id) finish('interrupted', eventError(data));
    });
    const unsubscribeClosed = Events.On('rdp:closed', (event) => {
      const data = event.data as { id: string };
      if (data.id === grant.id) finish('disconnected');
    });
    return () => {
      ready.disposed = true;
      clearTimeout(timer);
      unsubscribe();
      unsubscribeClosed();
      ready.stop(uiMessage('rdp:rDPWorkspaceClosed'));
      ready.reject(uiMessage('rdp:rDPWorkspaceClosed'));
      const closingError = shutdown();
      if (closingError) console.error(closingError);
      desktop?.remove();
      void CloseRDP(grant.id).catch(() => {});
    };
  }, [grant, ready, setError, finish, shutdown]);

  useEffect(() => {
    const host = container.current;
    if (!visible || status !== 'connected' || !host) return;
    if (resolution !== 'dynamic') {
      const [width, height] = resolution.split('x').map(Number);
      ui.current?.resize(width, height, 100);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    let last = '';
    function resize() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!host || !ready.running) return;
        const size = desktopGeometry(
          host.clientWidth,
          host.clientHeight,
          highDensity && scale === 'fit' ? window.devicePixelRatio : 1,
        );
        if (!size) return;
        const next = JSON.stringify(size);
        if (last === next) return;
        try {
          ui.current?.resize(size.width, size.height, size.scale);
          last = next;
          actionSucceeded('resize');
        } catch (error) {
          actionFailed('resize', error);
        }
      }, 180);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    let media: MediaQueryList;
    function watchDensity() {
      media?.removeEventListener('change', watchDensity);
      media = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      media.addEventListener('change', watchDensity);
      resize();
    }
    watchDensity();
    return () => {
      clearTimeout(timer);
      media.removeEventListener('change', watchDensity);
      observer.disconnect();
    };
  }, [resolution, status, visible, highDensity, scale, ready]);

  useEffect(() => {
    const host = container.current;
    if (!host || !mac || !visible || status !== 'connected') return;
    const route = (event: KeyboardEvent) => routeMacCommand(event, keyboardTarget === 'remote');
    host.addEventListener('keydown', route, true);
    host.addEventListener('keyup', route, true);
    return () => {
      host.removeEventListener('keydown', route, true);
      host.removeEventListener('keyup', route, true);
    };
  }, [keyboardTarget, mac, visible, status]);

  useEffect(() => {
    if (visible && status === 'connected' && !document.activeElement?.closest('[role=tablist]'))
      focusDesktop();
  }, [visible, status]);
  useEffect(() => {
    ui.current?.setVisibility(visible && status === 'connected');
  }, [visible, status]);
  useEffect(() => {
    container.current?.querySelector('iron-remote-desktop')?.setAttribute('scale', scale);
  }, [scale, status]);

  return {
    grant,
    target,
    environment,
    failure,
    busy,
    pending,
    onRetry,
    onEdit,
    onResolution,
    view,
    container,
    ui,
    error,
    actionError,
    setActionError,
    actionFailed,
    actionSucceeded,
    status,
    clipboard,
    setClipboard,
    activeClipboard,
    resolution,
    setResolution,
    scale,
    setScale,
    mac,
    highDensity,
    setHighDensity,
    keyboardTarget,
    setKeyboardTarget,
    fullscreen,
    toolbarCollapsed,
    setToolbarCollapsed,
    optionsOpen,
    setOptionsOpen,
    focusDesktop,
    ready,
    finish,
  };
}
