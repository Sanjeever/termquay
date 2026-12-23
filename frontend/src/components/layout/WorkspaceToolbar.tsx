import { useContext, type ComponentProps, type ReactNode, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { ActivityHost, navigateActivity } from './WorkbenchSlots';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n/index.ts';
import Icon from '../Icon';
import Tooltip from '../Tooltip';

type Tool = {
  /** Stable ID used for the keyboard target. */
  id: string;
  /** Localized name in the toolbar and tool picker. */
  label: string;
  /** Symbol used when the toolbar collapses to icons. */
  icon: ComponentProps<typeof Icon>['name'];
  /** Whether the associated dock is visible. */
  active?: boolean;
  /** Localized activity label for the assistant. */
  status?: string;
  /** Show an exclamation mark even in icon-only layouts. */
  attention?: boolean;
  /** Whether the current connection permits this action. */
  disabled?: boolean;
  /** Target for returning focus when a panel closes. */
  buttonRef?: Ref<HTMLButtonElement>;
  onClick(): void;
};

function ToolButton({ tool }: { tool: Tool }) {
  return (
    <Tooltip
      placement={tool.id === 'monitor' || tool.id === 'ai' ? 'bottom' : 'right'}
      content={tool.status ? `${tool.label} · ${tool.status}` : tool.label}
    >
      <button
        ref={tool.buttonRef}
        className="session-tool workspace-tool"
        data-workspace-tool={tool.id}
        aria-label={tool.label}
        aria-pressed={tool.active}
        aria-description={tool.status}
        disabled={tool.disabled}
        onClick={tool.onClick}
      >
        <Icon name={tool.icon} width="15" />
        {tool.status && (
          <span className="ai-activity" role="status">
            {tool.attention ? '!' : '…'}
            <span className="sr-only"> {tool.status}</span>
          </span>
        )}
      </button>
    </Tooltip>
  );
}

export default function WorkspaceToolbar({
  visible = true,
  assistant,
  files,
  monitor,
  tools,
  tabs,
  children,
}: {
  visible?: boolean;
  files: Tool;
  monitor: Tool;
  assistant?: Tool;
  tools?: Tool[];
  tabs?: ReactNode;
  children: ReactNode;
}) {
  useTranslation();
  const host = useContext(ActivityHost);
  const buttons = (
    <div
      className="activity-tools"
      role="group"
      aria-label={t('files:sSHWorkspaceTools')}
      onKeyDown={navigateActivity}
    >
      <ToolButton tool={files} />
      {tools?.map((tool) => (
        <ToolButton key={tool.id} tool={tool} />
      ))}
    </div>
  );
  return (
    <div className="workspace-toolbar ssh-toolbar">
      {host ? visible && createPortal(buttons, host) : buttons}
      <div className="ssh-toolbar__tabs">{tabs}</div>
      {children}
      <div className="ssh-toolbar__inspectors">
        <ToolButton tool={monitor} />
        {assistant && <ToolButton tool={assistant} />}
      </div>
    </div>
  );
}
