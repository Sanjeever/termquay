import { Keyboard, Maximize, Minimize, SlidersHorizontal, Unplug } from 'lucide-react';
import { connectionStateLabel } from '../../i18n/connectionState';
import { t as translate } from '../../i18n/index.ts';

import Tooltip from '../../components/Tooltip';
import SelectControl from '../../components/SelectControl';
import ErrorNotice from '../../components/ErrorNotice';
import { errorMessage } from '../../lib/errors';
import { forwardRef } from 'react';
import {
  Button,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  PopoverTrigger,
  PopoverContent,
  Switch,
} from '../../components/ui';
import { Dropdown, Popover } from '../../components/Popover';
import type { Grant } from '../../../bindings/github.com/Sanjeever/termquay/internal/rdp/models';
import useRDPDesktop from './useRDPDesktop';

export type RDPOptions = {
  clipboard: boolean;
  resolution: string;
  client?: string;
  gateway?: string;
};
export type RDPHandle = {
  connect(username: string, password: string, domain: string): Promise<void>;
  cancel(): void;
  focus(): void;
  options(): RDPOptions;
};
export type RDPViewProps = {
  grant?: Grant;
  target: string;
  environment: string;
  visible: boolean;
  failure?: unknown;
  busy: boolean;
  pending?: boolean;
  onRetry(): void;
  onEdit(): void;
  onState(state: string): void;
  options: RDPOptions;
  onResolution(value: string): Promise<void>;
};
const RDPView = forwardRef<RDPHandle, RDPViewProps>(function RDPView(props, ref) {
  const desktop = useRDPDesktop(props, ref);
  const {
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
  } = desktop;

  return (
    <div className="rdp-view" ref={view} data-keyboard-target={keyboardTarget}>
      <div className="rdp-controls" hidden={fullscreen && toolbarCollapsed}>
        <div className="rdp-identity">
          <Tooltip content={target}>
            <span className="session-target">{target}</span>
          </Tooltip>
          {environment && (
            <span className={`connection-environment ${environment}`}>
              {
                (
                  {
                    production: translate('rdp:production'),
                    staging: translate('rdp:staging'),
                    development: translate('rdp:development'),
                  } as Record<string, string>
                )[environment]
              }
            </span>
          )}
          <span
            className="session-state"
            role="status"
            data-connected={!pending && status === 'connected'}
          >
            {connectionStateLabel(pending ? 'connecting' : status)}
          </span>
        </div>
        <div className="rdp-toolbar" hidden={status !== 'connected' || !grant}>
          <Dropdown>
            <DropdownTrigger>
              <Button size="sm" variant="light" isDisabled={status !== 'connected'}>
                <Keyboard size={15} aria-hidden />
                {translate('rdp:keyCombinations')}
              </Button>
            </DropdownTrigger>
            <DropdownMenu
              aria-label={translate('rdp:remoteKeyCombinations')}
              onAction={(key) => {
                if (key === 'secure') ui.current?.ctrlAltDel();
                else ui.current?.metaKey();
                focusDesktop();
              }}
            >
              <DropdownItem key="secure">Ctrl + Alt + Del</DropdownItem>
              <DropdownItem key="windows">{translate('rdp:windowsKey')}</DropdownItem>
            </DropdownMenu>
          </Dropdown>
          <label>
            {translate('rdp:localZoom')}
            <SelectControl
              aria-label={translate('rdp:localZoom')}
              value={scale}
              onChange={(e) => setScale(e.target.value as 'fit' | 'real')}
            >
              <option value="fit">{translate('rdp:fitWindow')}</option>
              <option value="real">{translate('rdp:actualPixels')}</option>
            </SelectControl>
          </label>
          <Popover
            isOpen={optionsOpen}
            onOpenChange={setOptionsOpen}
            portalContainer={view.current || undefined}
            placement="bottom-start"
          >
            <PopoverTrigger>
              <Button size="sm" variant="light">
                <SlidersHorizontal size={14} aria-hidden />
                {translate('rdp:desktopOptions')}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              role="dialog"
              aria-label={translate('rdp:desktopOptions')}
              className="rdp-options-panel"
            >
              <label>
                {translate('rdp:applicationShortcuts')}
                <SelectControl
                  aria-label={translate('rdp:rDPApplicationShortcutRouting')}
                  title={translate('rdp:keyCombinationsInterceptedByTheOperatingSystemAre')}
                  value={keyboardTarget}
                  onChange={(e) => {
                    setKeyboardTarget(e.target.value as 'local' | 'remote');
                    setOptionsOpen(false);
                    focusDesktop();
                  }}
                >
                  <option value="local">{translate('rdp:preferLocal')}</option>
                  <option value="remote">
                    {translate(mac ? 'rdp:macRemoteKeys' : 'rdp:sendToRemote')}
                  </option>
                </SelectControl>
              </label>
              <label>
                {translate('rdp:remoteResolution')}
                <SelectControl
                  aria-label={translate('rdp:remoteResolution')}
                  disabled={status !== 'connected'}
                  value={resolution}
                  onChange={async (e) => {
                    const value = e.target.value;
                    try {
                      await onResolution(value);
                      setResolution(value);
                      actionSucceeded('resolution');
                    } catch (e) {
                      actionFailed('resolution', e);
                    }
                  }}
                >
                  <option value="dynamic">{translate('rdp:fitWindow')}</option>
                  <option value="1280x800">1280 × 800</option>
                  <option value="1920x1080">1920 × 1080</option>
                </SelectControl>
              </label>
              {resolution === 'dynamic' && scale === 'fit' && (
                <label>
                  {translate('rdp:highDensity')}
                  <Switch
                    size="sm"
                    aria-label={translate('rdp:highDensity')}
                    isSelected={highDensity}
                    onValueChange={setHighDensity}
                  />
                </label>
              )}
              <div className="rdp-clipboard-option">
                <span>{translate('rdp:textClipboard')}</span>
                <Switch
                  size="sm"
                  aria-label={translate('rdp:textClipboard')}
                  isSelected={clipboard}
                  onValueChange={setClipboard}
                />
              </div>
              {clipboard !== activeClipboard && (
                <Button size="sm" variant="bordered" isDisabled={busy} onPress={onRetry}>
                  {translate('rdp:applyAndReconnect')}
                </Button>
              )}
            </PopoverContent>
          </Popover>
          {activeClipboard && (
            <>
              <Button
                size="sm"
                variant="light"
                isDisabled={status !== 'connected'}
                onPress={() => {
                  ui.current
                    ?.sendClipboardData()
                    .then(() => {
                      actionSucceeded('clipboard');
                      focusDesktop();
                    })
                    .catch((e) => actionFailed('clipboard', e));
                }}
              >
                {translate('rdp:pasteToRemote')}
              </Button>
              <Button
                size="sm"
                variant="light"
                isDisabled={status !== 'connected'}
                onPress={() => {
                  ui.current
                    ?.saveRemoteClipboardData()
                    .then(() => {
                      actionSucceeded('clipboard');
                      focusDesktop();
                    })
                    .catch((e) => actionFailed('clipboard', e));
                }}
              >
                {translate('rdp:copyToLocal')}
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="light"
            onPress={() => {
              const operation = document.fullscreenElement
                ? document.exitFullscreen()
                : view.current?.requestFullscreen();
              operation
                ?.then(() => {
                  actionSucceeded('fullscreen');
                  focusDesktop();
                })
                .catch((e) => actionFailed('fullscreen', e));
            }}
          >
            {fullscreen ? <Minimize size={14} aria-hidden /> : <Maximize size={14} aria-hidden />}
            {translate('rdp:toggleFullscreen')}
          </Button>
          <Button size="sm" variant="light" color="danger" onPress={() => finish('disconnected')}>
            <Unplug size={14} aria-hidden />
            {translate('rdp:disconnect')}
          </Button>
          {fullscreen && (
            <Button
              size="sm"
              variant="light"
              onPress={() => {
                setToolbarCollapsed(true);
                focusDesktop();
              }}
            >
              {translate('rdp:collapseToolbar')}
            </Button>
          )}
        </div>
      </div>
      {fullscreen && toolbarCollapsed && (
        <button
          className="rdp-toolbar-reveal"
          aria-label={translate('rdp:showRemoteDesktopToolbar')}
          onClick={() => {
            setToolbarCollapsed(false);
            requestAnimationFrame(() =>
              view.current?.querySelector<HTMLElement>('.rdp-toolbar button')?.focus(),
            );
          }}
        >
          {translate('rdp:showToolbar')}
        </button>
      )}
      <div className="rdp-canvas" ref={container} hidden={status !== 'connected' || !grant} />
      {status === 'connected' && (
        <ErrorNotice
          message={errorMessage(actionError?.message || '')}
          onDismiss={() => setActionError(undefined)}
        />
      )}
      {failure || !grant || ready.ended ? (
        <div className="rdp-failure" role="status">
          <h2>
            {failure
              ? translate('rdp:connectionIncomplete')
              : ready.ended
                ? connectionStateLabel(status)
                : pending
                  ? translate('rdp:connecting')
                  : translate('rdp:notYetConnected')}
          </h2>
          <div className="button-row">
            <Button size="sm" color="primary" isDisabled={busy} onPress={onRetry}>
              {!grant && !failure ? translate('rdp:connect') : translate('rdp:retry')}
            </Button>
            <Button size="sm" variant="bordered" isDisabled={busy} onPress={onEdit}>
              {translate('rdp:editConnection')}
            </Button>
          </div>
          <label className="checkbox-label">
            <input
              type="checkbox"
              disabled={busy}
              checked={clipboard}
              onChange={(e) => setClipboard(e.target.checked)}
            />
            {translate('rdp:textClipboard')}
          </label>
          {((failure ? errorMessage(failure) : '') || error) && (
            <details>
              <summary>{translate('rdp:technicalDetails')}</summary>
              <p className="error" role="alert">
                {failure ? errorMessage(failure) : error}
              </p>
            </details>
          )}
        </div>
      ) : (
        <div className="session-status">
          <span>{connectionStateLabel(status)}</span>
          {error && (
            <details>
              <summary>{translate('rdp:technicalDetails')}</summary>
              <span role="alert" className="error">
                {error}
              </span>
            </details>
          )}
        </div>
      )}
    </div>
  );
});

export default RDPView;
