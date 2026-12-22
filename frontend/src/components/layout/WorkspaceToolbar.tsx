import {
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Pin, PinOff, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { t } from '../../i18n/index.ts';
import { useMessageState } from '../../i18n/useMessageState';
import Icon from '../Icon';
import Tooltip from '../Tooltip';

type Tool = {
  /** Stable ID used for the keyboard target and local pin preference. */
  id: string;
  /** Localized name in the toolbar and tool picker. */
  label: string;
  /** Symbol used when the toolbar collapses to icons. */
  icon: ComponentProps<typeof Icon>['name'];
  /** Whether the associated dock is visible. */
  active?: boolean;
  /** Active operations that must stay visible even if unpinned. */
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

const storageKey = 'termquay.layout.pinned-tools';
const pinEvent = 'termquay:pinned-tools';

function subscribe(notify: () => void) {
  window.addEventListener(pinEvent, notify);
  return () => window.removeEventListener(pinEvent, notify);
}

function readPins() {
  return localStorage.getItem(storageKey) ?? '';
}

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

function ToolPicker({ tools }: { tools: Tool[] }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useMessageState();
  const launching = useRef(false);
  const pins = new Set(useSyncExternalStore(subscribe, readPins).split(',').filter(Boolean));
  function togglePin(id: string) {
    const next = new Set(pins);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    try {
      localStorage.setItem(storageKey, [...next].join(','));
      window.dispatchEvent(new Event(pinEvent));
      setError('');
    } catch (cause) {
      setError(cause);
    }
  }
  return (
    <>
      {tools
        .filter((tool) => pins.has(tool.id) || tool.active || tool.count)
        .map((tool) => (
          <ToolButton key={tool.id} tool={tool} />
        ))}
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Tooltip content={t('files:workspaceTools')}>
          <Popover.Trigger
            className="icon-button"
            data-tool-picker=""
            aria-label={t('files:workspaceTools')}
          >
            <SlidersHorizontal size={15} />
          </Popover.Trigger>
        </Tooltip>
        <Popover.Portal>
          <Popover.Content
            className="workspace-tool-picker"
            aria-label={t('files:workspaceTools')}
            align="end"
            sideOffset={5}
            collisionPadding={8}
            onCloseAutoFocus={(event) => {
              // Let the chosen panel or dialog take focus instead of the picker trigger.
              if (launching.current) event.preventDefault();
              launching.current = false;
            }}
          >
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {tools.map((tool) => {
              const pinned = pins.has(tool.id);
              const action = t(pinned ? 'files:unpinTool' : 'files:pinTool', { name: tool.label });
              return (
                <div key={tool.id} className="workspace-tool-picker__row">
                  <button
                    className="session-tool"
                    aria-pressed={tool.active}
                    disabled={tool.disabled}
                    onClick={() => {
                      launching.current = true;
                      setOpen(false);
                      tool.onClick();
                    }}
                  >
                    <Icon name={tool.icon} width="15" />
                    {tool.label}
                  </button>
                  <Tooltip content={action}>
                    <button
                      className="icon-button"
                      aria-label={action}
                      aria-pressed={pinned}
                      onClick={() => togglePin(tool.id)}
                    >
                      {pinned ? <PinOff size={14} /> : <Pin size={14} />}
                    </button>
                  </Tooltip>
                </div>
              );
            })}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </>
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
      {tools && <ToolPicker tools={tools} />}
      {children}
    </div>
  );
}
