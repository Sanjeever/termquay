import type useLocalWorkspace from './useLocalWorkspace';

import { DropdownItem, DropdownMenu, DropdownSection, DropdownTrigger } from '../../components/ui';
import { t } from '../../i18n';
import Icon from '../../components/Icon';
import { Dropdown } from '../../components/Popover';
import Tooltip from '../../components/Tooltip';
import { commandAttentionLabels } from './commandAttention';
import {
  localPaneCount,
  localSplitPlan,
  localWorkspaceLayouts,
  type LocalWorkspaceLayout,
} from './localWorkspaceLayout';

export default function LocalWorkspaceToolbar({
  workspace,
}: {
  workspace: ReturnType<typeof useLocalWorkspace>;
}) {
  const {
    shells,
    sessions,
    panes,
    active,
    layout,
    maximized,
    setMaximized,
    busy,
    setToolbar,
    tabs,
    count,
    sessionLabels,
    restoreTerminalFocus,
    showSession,
    openTerminal,
    changeLayout,
    splitTerminal,
    closeTerminal,
  } = workspace;

  return (
    <>
      <div className="local-workspace-toolbar">
        <div
          ref={tabs}
          className="local-terminal-tabs"
          role="group"
          aria-label={t('terminal:workspaceTerminals')}
        >
          {sessions.map((session, index) => (
            <div
              className={`local-terminal-tab ${active === session.id ? 'active' : ''}`}
              key={session.id}
              onMouseDown={(event) => {
                if (event.button === 1) event.preventDefault();
              }}
              onAuxClick={(event) => {
                if (event.button !== 1) return;
                event.preventDefault();
                event.stopPropagation();
                if (!busy) closeTerminal(session.id);
              }}
            >
              <button
                className="local-terminal-tab-select"
                aria-pressed={active === session.id}
                title={`${session.shell} · ${session.directory}`}
                onClick={() => showSession(session.id)}
                onKeyDown={(event) => {
                  let target = index;
                  if (event.key === 'ArrowRight') target = (index + 1) % sessions.length;
                  else if (event.key === 'ArrowLeft')
                    target = (index + sessions.length - 1) % sessions.length;
                  else if (event.key === 'Home') target = 0;
                  else if (event.key === 'End') target = sessions.length - 1;
                  else return;
                  event.preventDefault();
                  showSession(sessions[target].id);
                }}
              >
                <Icon name="terminal" width="13" />
                <span className="local-terminal-tab-label">{sessionLabels[index]}</span>
                {session.attention && (
                  <span
                    className={`terminal-program-state ${session.attention}`}
                    title={[session.program?.app, session.program?.title, session.program?.message]
                      .filter(Boolean)
                      .join(' · ')}
                  >
                    {commandAttentionLabels[session.attention]}
                    {session.program?.progress !== undefined ? ` ${session.program.progress}%` : ''}
                  </span>
                )}
                {session.ended && <span>{t('terminal:sessionExited')}</span>}
              </button>
              <button
                className="icon-button local-terminal-tab-close"
                aria-label={t('terminal:closePane', {
                  name: sessionLabels[index],
                })}
                disabled={busy}
                onClick={() => closeTerminal(session.id)}
              >
                <Icon name="close" width="12" />
              </button>
            </div>
          ))}
        </div>
        {(['Right', 'Down'] as const).map((direction) => {
          const label = t(
            direction === 'Right' ? 'terminal:splitTerminalRight' : 'terminal:splitTerminalDown',
          );
          return (
            <Tooltip content={label} key={direction}>
              <button
                className="icon-button local-quick-split"
                aria-label={label}
                disabled={busy || !localSplitPlan(layout, panes, active, direction)}
                onClick={() => void splitTerminal(direction)}
              >
                <Icon name={direction === 'Right' ? 'splitColumns' : 'splitRows'} width="15" />
              </button>
            </Tooltip>
          );
        })}
        <Dropdown onClose={restoreTerminalFocus}>
          <DropdownTrigger>
            <button
              className="icon-button"
              aria-label={t('terminal:workspaceLayout')}
              disabled={busy}
              title={t('terminal:workspaceLayout')}
            >
              <Icon name="workspaces" width="16" />
            </button>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={t('terminal:workspaceLayout')}
            onAction={(key) => {
              if (key === 'right' || key === 'down')
                void splitTerminal(key === 'right' ? 'Right' : 'Down');
              else changeLayout(String(key) as LocalWorkspaceLayout);
            }}
          >
            <DropdownSection showDivider>
              <DropdownItem
                key="right"
                startContent={<Icon name="splitColumns" width="16" />}
                isDisabled={!localSplitPlan(layout, panes, active, 'Right')}
              >
                {t('terminal:splitTerminalRight')}
              </DropdownItem>
              <DropdownItem
                key="down"
                startContent={<Icon name="splitRows" width="16" />}
                isDisabled={!localSplitPlan(layout, panes, active, 'Down')}
              >
                {t('terminal:splitTerminalDown')}
              </DropdownItem>
            </DropdownSection>
            <DropdownSection>
              {(Object.keys(localWorkspaceLayouts) as LocalWorkspaceLayout[]).map((value) => (
                <DropdownItem
                  key={value}
                  endContent={layout === value ? '✓' : undefined}
                  startContent={
                    <span
                      className="local-layout-preview"
                      aria-hidden="true"
                      style={{
                        gridTemplateColumns: `repeat(${localWorkspaceLayouts[value].columns}, 1fr)`,
                        gridTemplateRows: `repeat(${localWorkspaceLayouts[value].rows}, 1fr)`,
                      }}
                    >
                      {Array.from({ length: localPaneCount(value) }, (_, index) => (
                        <i key={index} />
                      ))}
                    </span>
                  }
                >
                  {t(`terminal:layout_${value}`)}
                </DropdownItem>
              ))}
            </DropdownSection>
          </DropdownMenu>
        </Dropdown>
        <Tooltip content={t('terminal:newTerminalInWorkspace')}>
          <button
            className="icon-button"
            aria-label={t('terminal:newTerminalInWorkspace')}
            disabled={busy}
            onClick={() => {
              void openTerminal();
            }}
          >
            <Icon name="plus" width="14" />
          </button>
        </Tooltip>
        <Dropdown onClose={restoreTerminalFocus}>
          <DropdownTrigger>
            <button
              className="icon-button"
              aria-label={t('common:localTerminalOptions')}
              disabled={busy}
            >
              <Icon name="chevron" width="12" style={{ transform: 'rotate(90deg)' }} />
            </button>
          </DropdownTrigger>
          <DropdownMenu
            aria-label={t('common:localTerminalOptions')}
            onAction={(kind) => {
              void openTerminal(String(kind));
            }}
          >
            {shells.map((shell) => (
              <DropdownItem key={shell.id}>{shell.name}</DropdownItem>
            ))}
          </DropdownMenu>
        </Dropdown>
        <div className="local-terminal-tools" ref={setToolbar} />
        {count > 1 && (
          <Tooltip content={t(maximized ? 'terminal:restorePanes' : 'terminal:maximizePane')}>
            <button
              className="icon-button"
              aria-label={t(maximized ? 'terminal:restorePanes' : 'terminal:maximizePane')}
              aria-pressed={maximized}
              disabled={count === 1}
              onClick={() => setMaximized((value) => !value)}
            >
              <Icon name="focus" width="14" />
            </button>
          </Tooltip>
        )}
      </div>
    </>
  );
}
