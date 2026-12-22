import type useDockerWorkspace from './useDockerWorkspace';
import { defaultSocket } from './useDockerWorkspace';

import { Button, DropdownTrigger, DropdownMenu, DropdownItem } from '../../components/ui';
import { t as translate } from '../../i18n/index.ts';
import ErrorNotice from '../../components/ErrorNotice';
import Icon from '../../components/Icon';
import { Dropdown } from '../../components/Popover';
import SelectControl from '../../components/SelectControl';

export default function DockerToolbar({
  model,
  onBack,
}: {
  onBack?(): void;
  model: ReturnType<typeof useDockerWorkspace>;
}) {
  const {
    targets,
    target,
    workspace,
    live,
    setRefresh,
    listBusy,
    settingsOpen,
    setSettingsOpen,
    socketDraft,
    setSocketDraft,
    saving,
    settingsError,
    consoles,
    chooseTarget,
    saveSocket,
    revealConsole,
  } = model;

  return (
    <>
      <header className="docker-toolbar">
        {onBack ? (
          <>
            <Button size="sm" variant="light" onPress={onBack}>
              ← {translate('docker:sSHWorkspace')}
            </Button>
            <strong>{target?.name}</strong>
            <span>{live ? target?.address : translate('docker:disconnected')}</span>
          </>
        ) : (
          <SelectControl
            aria-label={translate('docker:sSHWorkspace')}
            value={workspace}
            disabled={saving}
            onChange={(event) => chooseTarget(event.target.value)}
          >
            <option value="">{translate('docker:selectWorkspace')}</option>
            {target && !live && (
              <option
                value={workspace}
              >{`${target.name} · ${translate('docker:disconnected')}`}</option>
            )}
            {targets.map((item) => (
              <option key={item.id} value={item.id}>{`${item.name} · ${item.address}`}</option>
            ))}
          </SelectControl>
        )}
        <Button
          size="sm"
          variant="light"
          isDisabled={!live || listBusy}
          isLoading={listBusy}
          onPress={() => setRefresh((value) => value + 1)}
        >
          <Icon name="refresh" width="14" />
          {translate('docker:refresh')}
        </Button>
        <div className="docker-toolbar-spacer" />
        {consoles.length > 0 && (
          <Dropdown>
            <DropdownTrigger>
              <button className="session-tool">
                {translate('docker:terminal')} ({consoles.length})<Icon name="chevron" width="12" />
              </button>
            </DropdownTrigger>
            <DropdownMenu
              aria-label={translate('docker:openTerminals')}
              onAction={(id) => {
                const item = consoles.find((value) => value.id === id);
                if (item) revealConsole(item);
              }}
            >
              {consoles.map((item) => (
                <DropdownItem key={item.id} description={item.target.address}>
                  {item.target.name} / {item.name}
                </DropdownItem>
              ))}
            </DropdownMenu>
          </Dropdown>
        )}
        <button
          className="session-tool"
          aria-expanded={settingsOpen}
          disabled={!target || saving}
          onClick={() => setSettingsOpen((value) => !value)}
        >
          <Icon name="settings" width="14" />
          {translate('docker:connectionSettings')}
        </button>
      </header>
      {settingsOpen && (
        <form
          className="docker-settings"
          onSubmit={(event) => {
            event.preventDefault();
            void saveSocket();
          }}
        >
          <label className="form-field">
            Docker socket
            <input
              value={socketDraft}
              maxLength={4096}
              placeholder={defaultSocket}
              onChange={(event) => setSocketDraft(event.target.value)}
              disabled={saving}
            />
          </label>
          <Button size="sm" type="submit" isLoading={saving}>
            {translate('docker:apply')}
          </Button>
          <ErrorNotice message={settingsError} />
        </form>
      )}
      {!workspace && (
        <div className="docker-empty" role="status">
          {translate(targets.length ? 'docker:selectWorkspace' : 'docker:connectSSH')}
        </div>
      )}
      {workspace && !live && (
        <div className="docker-disconnected" role="status">
          {translate('docker:disconnectedContent', { host: target?.name })}
        </div>
      )}
    </>
  );
}
