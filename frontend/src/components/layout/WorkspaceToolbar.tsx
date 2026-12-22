import { type ComponentProps, type ReactNode, type Ref } from 'react';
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
  /** Active operations that must stay visible. */
  count?: number;
  /** Activity remains readable when the panel is hidden. */
  status?: string;
  /** Show an exclamation mark even in icon-only layouts. */
  attention?: boolean;
  /** Whether the current connection permits this action. */
  disabled?: boolean;
  /** Target for returning focus when a panel closes. */
  buttonRef?: Ref<HTMLButtonElement>;
  onClick(): void;
};

function ToolButton({ tool, label = false }: { tool: Tool; label?: boolean }) {
  return (
    <Tooltip
      content={
        tool.status
          ? `${tool.label} · ${tool.status}`
          : tool.count
            ? `${tool.label} (${tool.count})`
            : tool.label
      }
    >
      <button
        ref={tool.buttonRef}
        className="session-tool workspace-tool"
        data-workspace-tool={tool.id}
        aria-label={tool.label}
        aria-pressed={tool.active}
        aria-description={tool.status || (tool.count ? `${tool.label}: ${tool.count}` : undefined)}
        disabled={tool.disabled}
        onClick={tool.onClick}
      >
        <Icon name={tool.icon} width="15" />
        {label && <span className="workspace-tool__label">{tool.label}</span>}
        {tool.status && (
          <span className="ai-activity" role="status">
            {tool.attention ? '!' : '…'}
            <span className="workspace-tool__label"> {tool.status}</span>
          </span>
        )}
        {!!tool.count && (
          <span className="workspace-tool-count" aria-hidden="true">
            {tool.count}
          </span>
        )}
      </button>
    </Tooltip>
  );
}

export default function WorkspaceToolbar({
  assistant,
  files,
  monitor,
  tools,
  tabs,
  children,
}: {
  files: Tool;
  monitor: Tool;
  assistant?: Tool;
  tools?: Tool[];
  tabs?: ReactNode;
  children: ReactNode;
}) {
  useTranslation();
  return (
    <div
      className="workspace-toolbar ssh-toolbar"
      role="group"
      aria-label={t('files:sSHWorkspaceTools')}
      onKeyDown={(event) => {
        if (
          !(event.target instanceof HTMLButtonElement) ||
          !event.target.matches('[data-workspace-tool]') ||
          !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
        )
          return;
        const buttons = Array.from(
          event.currentTarget.querySelectorAll<HTMLButtonElement>(
            '[data-workspace-tool]:not(:disabled)',
          ),
        );
        const index = buttons.indexOf(event.target);
        event.preventDefault();
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? buttons.length - 1
              : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }}
    >
      <ToolButton tool={files} label />
      <div className="ssh-toolbar__tabs">{tabs}</div>
      <ToolButton tool={monitor} label />
      {assistant && <ToolButton tool={assistant} label />}
      {tools?.map((tool) => (
        <ToolButton key={tool.id} tool={tool} />
      ))}
      {children}
    </div>
  );
}
