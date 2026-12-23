import type useSSHWorkspace from './useSSHWorkspace';
import type useSSHDocks from './useSSHDocks';
import type useSSHPanes from './useSSHPanes';
import type useSSHTabs from './useSSHTabs';
import type sshPaneTabs from './sshPaneTabs';

import PaneLayoutIcon from '../../components/layout/PaneLayoutIcon';
import { FileTerminal } from 'lucide-react';
import { connectionStateLabel } from '../../i18n/connectionState';
import { t as translate } from '../../i18n/index.ts';
import Tooltip from '../../components/Tooltip';
import { Button, DropdownTrigger, DropdownMenu, DropdownItem } from '../../components/ui';
import { Dropdown } from '../../components/Popover';
import Icon from '../../components/Icon';
import WorkspaceToolbar from '../../components/layout/WorkspaceToolbar';
import { activityLabel } from '../ai/useAIActivity';

export default function SSHSessionToolbar({
  workspace,
  docks,
  panes,
  tabActions,
  tabStrip,
}: {
  workspace: ReturnType<typeof useSSHWorkspace>;
  docks: ReturnType<typeof useSSHDocks>;
  panes: ReturnType<typeof useSSHPanes>;
  tabActions: ReturnType<typeof useSSHTabs>;
  tabStrip: ReturnType<typeof sshPaneTabs>;
}) {
  const {
    state,
    onReconnect,
    automaticReconnect,
    onCancelReconnect,
    onDocker,
    aiState,
    onTransfers,
    onSnippets,
    busy,
    reconnect,
    activePane,
    split,
    splitDirection,
    splitColumns,
    maximized,
    setMaximized,
    terminals,
    fileOrder,
    restoring,
    directory,
    preparing,
    creating,
    filesToggle,
    monitorToggle,
    aiToggle,
    tunnelsToggle,
  } = workspace;
  const {
    tunnelCount,
    aiSettings,
    focus,
    setFocus,
    setNarrowPanel,
    toolView,
    filesShown,
    tunnelsShown,
    aiShown,
    monitorShown,
    toggleFiles,
    toggleMonitor,
    toggleAI,
    toggleTunnels,
  } = docks;
  const { active, moveActive, applyColumns, applyTwoPanes, pairFileAndTerminal } = panes;
  const { newTerminal } = tabActions;
  const { activeTab, inlineTabs, paneTabs } = tabStrip;

  return (
    <>
      <WorkspaceToolbar
        visible={workspace.visible}
        assistant={{
          id: 'ai',
          label: translate('files:aIAssistant'),
          icon: 'sparkles',
          active: aiShown,
          status: activityLabel(aiState),
          attention: aiState === 'awaiting_approval' || aiState === 'awaiting_answer',
          disabled: state !== 'connected' || aiSettings.locked,
          buttonRef: aiToggle,
          onClick: toggleAI,
        }}
        files={{
          id: 'files',
          label: translate('files:files'),
          icon: 'files',
          active: filesShown,
          buttonRef: filesToggle,
          onClick: toggleFiles,
        }}
        monitor={{
          id: 'monitor',
          label: translate('files:monitoring'),
          icon: 'monitor',
          active: monitorShown,
          buttonRef: monitorToggle,
          onClick: toggleMonitor,
        }}
        tools={[
          {
            id: 'search',
            label: translate('files:searchRemoteFiles'),
            icon: 'search',
            disabled: state !== 'connected',
            onClick: () => workspace.setFileTool('search'),
          },
          {
            id: 'terminal',
            label: translate('common:focusTerminal'),
            icon: 'console',
            disabled: creating || restoring || (!terminals.length && state !== 'connected'),
            onClick: tabActions.focusTerminal,
          },
          {
            id: 'logs',
            label: translate('common:remoteLog'),
            icon: 'logs',
            disabled: state !== 'connected',
            onClick: () => workspace.setFileTool('logs'),
          },
          ...(onTransfers
            ? [
                {
                  id: 'transfers',
                  label: translate('files:fileTransfers'),
                  icon: 'transfer' as const,
                  disabled: state !== 'connected',
                  onClick: () => onTransfers(directory, []),
                },
              ]
            : []),
          {
            id: 'snippets',
            label: translate('common:insertSnippet2').trim(),
            icon: 'code',
            disabled: state !== 'connected' || !terminals.includes(active),
            onClick: () => onSnippets(),
          },
          {
            id: 'tunnels',
            label: translate('files:portForwarding'),
            icon: 'tunnel',
            active: tunnelsShown,
            count: tunnelCount,
            buttonRef: tunnelsToggle,
            onClick: toggleTunnels,
          },
          ...(onDocker
            ? [
                {
                  id: 'docker',
                  label: translate('docker:dockerContainers'),
                  icon: 'container' as const,
                  disabled: state !== 'connected',
                  onClick: onDocker,
                },
              ]
            : []),
        ]}
        tabs={
          toolView ? (
            <button
              type="button"
              className="session-tool workspace-return"
              data-workspace-return=""
              onClick={() => setNarrowPanel(null)}
            >
              <Icon name="back" width="15" />
              <span>
                {activeTab
                  ? translate('files:returnToTab', { name: activeTab.label })
                  : translate('files:returnToWorkspace')}
              </span>
            </button>
          ) : inlineTabs ? (
            paneTabs(activePane)
          ) : (
            <span
              className="pane-location"
              title={fileOrder.includes(active) ? active : workspace.target}
            >
              <Icon name={fileOrder.includes(active) ? 'files' : 'terminal'} width={15} />
              <span>{fileOrder.includes(active) ? active : workspace.target}</span>
            </span>
          )
        }
      >
        <div className="ssh-terminal-actions" ref={workspace.setToolbarHost} hidden={!!toolView} />
        {!!fileOrder.length && !!terminals.length && !toolView && (
          <Tooltip content={translate('files:pairFileAndTerminal')}>
            <button
              className="icon-button"
              aria-label={translate('files:pairFileAndTerminal')}
              disabled={creating || restoring}
              onClick={() => pairFileAndTerminal()}
            >
              <FileTerminal size={16} />
            </button>
          </Tooltip>
        )}
        {state !== 'connected' && (
          <span className="session-state" role="status">
            {connectionStateLabel(state)}
          </span>
        )}
        {state === 'disconnected' && (
          <Button size="sm" variant="light" isDisabled={busy || preparing} onPress={onReconnect}>
            {translate('files:reconnect')}
          </Button>
        )}
        <Dropdown>
          <DropdownTrigger>
            <Tooltip content={translate('files:paneLayout')}>
              <button className="icon-button" aria-label={translate('files:paneLayout')}>
                <Icon name="sidebar" width="16" />
              </button>
            </Tooltip>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('files:paneActions')}
            disabledKeys={[
              ...(state !== 'connected' || terminals.length >= 16 ? ['new'] : []),
              ...(creating || restoring
                ? ['new', 'rows', 'columns', 'bottom', 'grid', 'move', 'merge']
                : []),
              ...(!active ? ['move'] : []),
              ...(!split ? ['maximize', 'merge'] : []),
            ]}
            onAction={(key) => {
              if (key === 'rows' || key === 'columns') applyTwoPanes(key);
              if (key === 'bottom' || key === 'grid') applyColumns(key);
              if (key === 'new') void newTerminal(splitColumns ? activePane : 1);
              if (key === 'move') moveActive();
              if (key === 'maximize') setMaximized((v) => !v);
              if (key === 'merge') panes.mergePanes();
            }}
          >
            <DropdownItem
              key="rows"
              startContent={<PaneLayoutIcon rows={2} columns={1} />}
              endContent={split && !splitColumns && splitDirection === 'rows' ? '✓' : null}
            >
              {translate('files:splitVertically')}
            </DropdownItem>
            <DropdownItem
              key="columns"
              startContent={<PaneLayoutIcon rows={1} columns={2} />}
              endContent={split && !splitColumns && splitDirection === 'columns' ? '✓' : null}
            >
              {translate('files:splitHorizontally')}
            </DropdownItem>
            <DropdownItem
              key="bottom"
              startContent={<PaneLayoutIcon rows={2} columns={2} wideTop />}
              endContent={splitColumns === 'bottom' ? '✓' : null}
            >
              {translate('files:editorAndTwoTerminals')}
            </DropdownItem>
            <DropdownItem
              key="grid"
              startContent={<PaneLayoutIcon rows={2} columns={2} />}
              endContent={splitColumns === 'grid' ? '✓' : null}
            >
              {translate('files:fourPaneGrid')}
            </DropdownItem>
            <DropdownItem key="new">
              {translate(
                splitColumns
                  ? 'common:newTerminal'
                  : splitDirection === 'rows'
                    ? 'files:newTerminalBelow'
                    : 'files:newTerminalOnTheRight',
              )}
            </DropdownItem>
            <DropdownItem key="move">{translate('files:moveCurrentTabToOtherPane')}</DropdownItem>
            <DropdownItem key="maximize">
              {maximized
                ? translate('files:restoreSplitPanes')
                : translate('files:maximizeCurrentPane')}
            </DropdownItem>
            <DropdownItem key="merge" showDivider>
              {translate('files:mergePanes')}
            </DropdownItem>
          </DropdownMenu>
        </Dropdown>
        <Tooltip content={translate('files:focusMode')}>
          <button
            className="icon-button focus-toggle"
            aria-label={translate('files:focusMode')}
            aria-pressed={focus}
            onClick={() => setFocus(!focus)}
          >
            <Icon name="focus" width="16" />
          </button>
        </Tooltip>
        <Dropdown>
          <DropdownTrigger>
            <Tooltip content={translate('files:sSHSessionActions')}>
              <button className="icon-button" aria-label={translate('files:sSHSessionActions')}>
                <Icon name="more" width="15" />
              </button>
            </Tooltip>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={translate('files:sSHSessionActions')}
            disabledKeys={[
              ...(busy || preparing ? ['reconnect'] : []),
              ...(!automaticReconnect ? ['automatic'] : []),
            ]}
            onAction={(key) => {
              if (key === 'automatic') {
                reconnect.toggle();
                if (reconnect.enabled) onCancelReconnect();
              } else onReconnect();
            }}
          >
            <DropdownItem key="reconnect">{translate('files:reconnect')}</DropdownItem>
            <DropdownItem key="automatic" endContent={reconnect.enabled ? '✓' : null}>
              {translate('files:reconnectAutomaticallyAfterDisconnecting')}
            </DropdownItem>
          </DropdownMenu>
        </Dropdown>
      </WorkspaceToolbar>
      {reconnect.status && (
        <div className="session-status" role="status">
          <span>{reconnect.status}</span>
          <button
            className="session-tool"
            onClick={() => {
              reconnect.toggle();
              onCancelReconnect();
            }}
          >
            {translate('files:stopAutomaticReconnect')}
          </button>
        </div>
      )}
    </>
  );
}
