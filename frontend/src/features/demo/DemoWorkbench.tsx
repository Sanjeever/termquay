import { t as translate } from '../../i18n/index.ts';

import Tooltip from '../../components/Tooltip';
import Workbench from '../../components/layout/Workbench';
import WorkspaceTabs from '../../components/layout/WorkspaceTabs';
import CommandPalette from '../../components/CommandPalette';
import Icon from '../../components/Icon';
import ConnectionCenter from '../connections/ConnectionCenter';
import AppearanceSettings from '../settings/AppearanceSettings';
import SettingsNavigation from '../settings/SettingsNavigation';
import { demoConnections, demoGroups, demoLatency, demoPreferences } from './data';
import DemoSSHWorkspace from './DemoSSHWorkspace';

import useDemoWorkbench from './useDemoWorkbench';
export default function DemoWorkbench(props: Parameters<typeof useDemoWorkbench>[0]) {
  const model = useDemoWorkbench(props);
  const {
    onExit,
    items,
    setItems,
    active,
    settings,
    setSettings,
    settingsSection,
    setSettingsSection,
    fontSize,
    setFontSize,
    palette,
    setPalette,
    error,
    root,
    current,
    visible,
    selectWorkspace,
    open,
    closeWorkspace,
    moveWorkspace,
    commands,
  } = model;

  return (
    <div
      ref={root}
      className="demo-workbench"
      onDragOverCapture={(event) => {
        if (event.dataTransfer.types.includes('Files')) event.preventDefault();
      }}
      onDropCapture={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <Workbench
        settings={settings}
        tabs={
          <WorkspaceTabs
            items={items.map((item) => ({
              ...item,
              environment: demoPreferences[item.id]?.environment,
            }))}
            active={active}
            onSelect={selectWorkspace}
            onClose={closeWorkspace}
            onNew={() => setPalette(true)}
            disableNew
            onSearch={() => setPalette(true)}
            onMove={moveWorkspace}
            onRename={(id, name) =>
              setItems((previous) =>
                previous.map((item) => (item.id === id ? { ...item, name } : item)),
              )
            }
          />
        }
        tools={
          <>
            <Tooltip content={translate('demo:commandSearch')}>
              <button
                className="icon-button"
                aria-label={translate('demo:commandSearch')}
                onClick={() => setPalette(true)}
              >
                <Icon name="search" />
              </button>
            </Tooltip>
            <Tooltip content={translate('demo:settings')}>
              <button
                className="icon-button"
                aria-label={translate('demo:settings')}
                aria-pressed={settings}
                onClick={() => setSettings((value) => !value)}
              >
                <Icon name="settings" />
              </button>
            </Tooltip>
          </>
        }
        status={
          <>
            {visible && current && (
              <>
                <span className="session-target">
                  {current.username}@{current.host}:{current.port}
                </span>
                <span className="workbench-connection" data-connected="true">
                  {translate('demo:connected')}
                </span>
              </>
            )}
            <div className="status-spacer" />
            {error && (
              <span className="error" role="alert">
                {error}
              </span>
            )}
            <span>{translate('demo:demoMode')}</span>
            <button onClick={onExit}>{translate('demo:exit')}</button>
          </>
        }
      >
        {settings && (
          <section className="settings-view" aria-label={translate('demo:demoSettings')}>
            <div className="settings-layout">
              <aside className="settings-sidebar">
                <div className="settings-header">
                  <button
                    className="icon-button"
                    aria-label={translate('demo:backToWorkspace')}
                    onClick={() => setSettings(false)}
                  >
                    <Icon name="back" width="16" />
                  </button>
                  <h1>{translate('demo:settings')}</h1>
                </div>
                <SettingsNavigation
                  demo
                  section={settingsSection}
                  onSelect={(id) => {
                    if (id === 'terminal' || id === 'appearance') setSettingsSection(id);
                  }}
                />
              </aside>
              <div className="settings-content">
                <AppearanceSettings
                  section={settingsSection}
                  fontSize={fontSize}
                  onFontSize={setFontSize}
                  demo
                  onDemo={onExit}
                />
              </div>
            </div>
          </section>
        )}
        <div className="connection-center-page" hidden={settings || !!current}>
          <ConnectionCenter
            active={!settings && !current}
            connections={demoConnections}
            groups={demoGroups}
            preferences={demoPreferences}
            sessions={Object.fromEntries(
              items.map((item) => [item.id, [translate('demo:connected')]]),
            )}
            demoLatency={demoLatency}
            onOpen={open}
            onEdit={() => {}}
            onNew={() => {}}
            onReload={() => {}}
            systemRDP={false}
            busy={false}
            loading={false}
            loadError=""
          />
        </div>
        <DemoSSHWorkspace model={model} />
      </Workbench>
      {palette && <CommandPalette commands={commands} onClose={() => setPalette(false)} />}
    </div>
  );
}
