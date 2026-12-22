import { t as translate } from '../../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import { memo, useMemo } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Browser } from '@wailsio/runtime';
import type {
  AIMessage,
  AIRunView,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import { errorMessage } from '../../lib/errors';
import AIToolCall, { ToolResult } from './AIToolCall';
import { aiRunning } from './useAIConversation';
import type { EditProposal } from './AIContext';

export const AIText = memo(function AIText({
  text,
  onError,
}: {
  text: string;
  onError(error: string): void;
}) {
  useTranslation();
  if (text.length > 32768) return <pre className="ai-plain-text">{text}</pre>;
  return (
    <Markdown
      skipHtml
      remarkPlugins={[remarkGfm]}
      components={{
        img: ({ alt }) => <span>{alt || translate('ai:image')}</span>,
        a: ({ href, children }) =>
          href && /^https?:\/\//i.test(href) ? (
            <a
              href={href}
              onClick={(event) => {
                event.preventDefault();
                void Browser.OpenURL(href).catch((e) => onError(errorMessage(e)));
              }}
            >
              {children}
            </a>
          ) : (
            <span>{children}</span>
          ),
      }}
    >
      {text}
    </Markdown>
  );
});

export default function AIConversation({
  messages,
  run,
  busy,
  onDecide,
  onReview,
  onFork,
  onError,
}: {
  messages: AIMessage[];
  run?: AIRunView;
  busy: boolean;
  onDecide(approved: boolean, answer?: string): void;
  onReview?(proposal: EditProposal): void;
  onFork(seq: number): void;
  onError(error: string): void;
}) {
  useTranslation();
  const results = useMemo(
    () =>
      new Map(
        messages
          .filter((m) => m.message.role === 'tool')
          .map((m) => [`${m.run_id}:${m.message.tool_call_id}`, m]),
      ),
    [messages],
  );
  const calls = useMemo(
    () =>
      new Set(
        messages.flatMap((m) =>
          (m.message.tool_calls || []).map((call) => `${m.run_id}:${call.id}`),
        ),
      ),
    [messages],
  );
  return (
    <>
      {messages.map((item) => {
        const m = item.message;
        if (m.role === 'status')
          return item.state === 'complete' || run?.id === item.run_id ? null : (
            <p className="ai-run-status muted" key={item.seq}>
              {m.content}
            </p>
          );
        if (m.role === 'tool')
          return calls.has(`${item.run_id}:${m.tool_call_id}`) ? null : (
            <details className="ai-tool-call" key={item.seq}>
              <summary>
                {translate('ai:toolResult')}
                {m.tool_call_id}
              </summary>
              {item.result && <ToolResult result={item.result} />}
            </details>
          );
        return (
          <article className={`ai-message ${m.role}`} key={item.seq}>
            <div className="ai-message-role">
              {m.role === 'user' ? translate('ai:you') : translate('ai:assistant')}
              {item.state === 'interrupted' ? translate('ai:responseInterrupted') : ''}
              {m.role === 'assistant' &&
                item.state === 'complete' &&
                !m.tool_calls?.length &&
                !aiRunning(run) && (
                  <button
                    type="button"
                    className="session-tool"
                    disabled={busy}
                    onClick={() => onFork(item.seq)}
                  >
                    {translate('ai:fork')}
                  </button>
                )}
            </div>
            {m.role === 'user' ? (
              <div className="ai-user-text">{m.content}</div>
            ) : (
              <div className="ai-markdown">
                <AIText text={m.content} onError={onError} />
              </div>
            )}
            {m.references?.map((r, index) => (
              <details className="ai-reference" key={index}>
                <summary>
                  {r.kind ? '' : translate('ai:terminalReference')}
                  {r.label || r.terminal.slice(0, 8)}
                </summary>
                <pre>{r.text}</pre>
              </details>
            ))}
            {m.tool_calls?.map((call) => (
              <AIToolCall
                key={call.id}
                call={call}
                result={results.get(`${item.run_id}:${call.id}`)}
                shell={
                  run?.pending?.call.id === call.id && run.id === item.run_id
                    ? run.pending.shell
                    : undefined
                }
                pending={run?.pending?.call.id === call.id && run.id === item.run_id}
                active={run?.id === item.run_id && aiRunning(run)}
                busy={busy}
                onDecide={onDecide}
                onReview={onReview}
              />
            ))}
          </article>
        );
      })}
    </>
  );
}
