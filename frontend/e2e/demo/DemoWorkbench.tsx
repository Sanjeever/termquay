import { t as translate } from '../../src/i18n/index.ts';

import { Monitor, PanelLeft, PanelRight, Scan } from 'lucide-react';
import { useState } from 'react';
import CommandCenter, { useLocationHistory } from '../../src/components/layout/CommandCenter';
import Tooltip from '../../src/components/Tooltip';
import Workbench from '../../src/components/layout/Workbench';
import WorkspaceTabs from '../../src/components/layout/WorkspaceTabs';
import CommandPalette from '../../src/components/CommandPalette';
import Icon from '../../src/components/Icon';
import ConnectionCenter from '../../src/features/connections/ConnectionCenter';
import AppearanceSettings from '../../src/features/settings/AppearanceSettings';
import SettingsNavigation from '../../src/features/settings/SettingsNavigation';
import { demoConnections, demoGroups, demoLatency, demoPreferences } from './data';
import DemoSSHWorkspace from './DemoSSHWorkspace';

import useDemoWorkbench from './useDemoWorkbench';
export default function DemoWorkbench(props: Parameters<typeof useDemoWorkbench>[0]) {
  const model = useDemoWorkbench(props);
  const {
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

  const sidebar = model.sidebar && !!current && !settings;
  const [groupsVisible, setGroupsVisible] = useState(true);
  const history = useLocationHistory(
    active,
    ['', ...items.map((item) => item.id)],
    selectWorkspace,
  );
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
        sidebarWidth={sidebar ? model.sidebarWidth : undefined}
        settings={settings}
        commandCenter={
          <CommandCenter
            {...history}
            title={
              settings
                ? translate('demo:settings')
                : [
                    model.selected[model.activePane]?.startsWith('/') && current
                      ? model.selected[model.activePane].split('/').pop()
                      : null,
                    current?.name || translate('common:connectionCenter'),
                  ]
                    .filter(Boolean)
                    .join(' — ')
            }
            onOpen={() => setPalette(true)}
          />
        }
        navigation={
          <button
            className="icon-button catalog-toggle"
            aria-label={translate('common:connectionCenter')}
            aria-pressed={current ? sidebar : groupsVisible}
            onClick={() => {
              if (!current) {
                setGroupsVisible(!groupsVisible);
                return;
              }
              if (!sidebar) {
                model.setFilesOpen(false);
                if (model.narrowPanel === 'files') model.setNarrowPanel(null);
              }
              model.setSidebar(!sidebar);
            }}
          >
            <Monitor size={16} />
          </button>
        }
        settingsAction={
          <Tooltip content={translate('demo:settings')}>
            <button
              className="icon-button relative"
              aria-label={translate('demo:settings')}
              aria-pressed={settings}
              onClick={() => setSettings(!settings)}
            >
              <Icon name="settings" />
            </button>
          </Tooltip>
        }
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
          visible && (
            <>
              <button
                className="icon-button"
                aria-label={translate('common:toggleSidebar')}
                onClick={model.toggleFiles}
              >
                <PanelLeft size={16} />
              </button>
              <button
                className="icon-button"
                aria-label={translate('demo:focusMode')}
                aria-pressed={model.focus}
                onClick={() => model.setFocus(!model.focus)}
              >
                <Scan size={16} />
              </button>
              <button
                className="icon-button"
                aria-label={translate('common:toggleMonitoringPanel')}
                onClick={model.toggleMonitor}
              >
                <PanelRight size={16} />
              </button>
            </>
          )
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
                />
              </div>
            </div>
          </section>
        )}
        <div
          className={sidebar ? 'sidebar-slot' : 'connection-center-page'}
          hidden={settings || (!!current && !sidebar)}
        >
          <ConnectionCenter
            groupsVisible={groupsVisible}
            active={!settings && (!current || sidebar)}
            sidebar={
              sidebar && current
                ? {
                    current: current.id,
                    width: model.sidebarWidth,
                    onWidth: model.setSidebarWidth,
                    onManage: () => {
                      model.setSidebar(false);
                      selectWorkspace('');
                    },
                    onClose: () => model.setSidebar(false),
                  }
                : undefined
            }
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
