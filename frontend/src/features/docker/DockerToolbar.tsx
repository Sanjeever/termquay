import type useDockerWorkspace from './useDockerWorkspace';
import { defaultSocket } from './useDockerWorkspace';

import { Button, DropdownTrigger, DropdownMenu, DropdownItem } from '../../components/ui';
import { t as translate } from '../../i18n/index.ts';
import ErrorNotice from '../../components/ErrorNotice';
import Icon from '../../components/Icon';
import IconAction from '../../components/IconAction';
import { Dropdown } from '../../components/Popover';

export default function DockerToolbar({
  model,
  onBack,
}: {
  onBack(): void;
  model: ReturnType<typeof useDockerWorkspace>;
}) {
  const {
    target,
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
    saveSocket,
    revealConsole,
  } = model;

  return (
    <>
      <header className="docker-toolbar">
        <IconAction icon="back" label={translate('docker:sSHWorkspace')} onPress={onBack} />
        <Icon name="container" width="17" />
        <strong>Docker</strong>
        <Icon name="chevron" width="13" />
        <strong title={target.name}>{target.name}</strong>
        <span title={target.address}>
          {live ? target.address : translate('docker:disconnected')}
        </span>
        <div className="docker-toolbar-spacer" />
        <IconAction
          icon="refresh"
          label={translate('docker:refresh')}
          isDisabled={!live || listBusy}
          isLoading={listBusy}
          onPress={() => setRefresh((value) => value + 1)}
        />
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
        <IconAction
          icon="settings"
          label={translate('docker:connectionSettings')}
          aria-expanded={settingsOpen}
          disabled={!target || saving}
          onClick={() => setSettingsOpen((value) => !value)}
        />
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
      {!live && (
        <div className="docker-disconnected" role="status">
          {translate('docker:disconnectedContent', { host: target.name })}
        </div>
      )}
    </>
  );
}
