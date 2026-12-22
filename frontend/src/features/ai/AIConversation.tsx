import { t as translate } from '../../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import { memo, useMemo, useRef, type ReactNode } from 'react';
import { Copy, GitBranch, Sparkles, UserRound } from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Browser, Clipboard } from '@wailsio/runtime';
import type {
  AIMessage,
  AIRunView,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import { errorMessage } from '../../lib/errors';
import AIToolCall, { ToolResult } from './AIToolCall';
import { aiRunning } from './useAIConversation';
import type { EditProposal } from './AIContext';

function CodeBlock({ children, onError }: { children: ReactNode; onError(error: string): void }) {
  const block = useRef<HTMLPreElement>(null);
  return (
    <div className="ai-code">
      <button
        type="button"
        className="icon-button"
        title={translate('ai:copyCode')}
        aria-label={translate('ai:copyCode')}
        onClick={() =>
          void Clipboard.SetText(block.current?.textContent ?? '').catch((e) =>
            onError(errorMessage(e)),
          )
        }
      >
        <Copy size={13} />
      </button>
      <pre ref={block}>{children}</pre>
    </div>
  );
}

export function ReasoningSummary({ text, live = false }: { text: string; live?: boolean }) {
  return (
    <details className="ai-reasoning">
      <summary>
        {translate('ai:reasoningSummary')}
        {live && (
          <span className="ai-reasoning__preview">
            <span>{text.slice(-2048)}</span>
          </span>
        )}
      </summary>
      <div>{text}</div>
    </details>
  );
}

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
        pre: ({ children }) => <CodeBlock onError={onError}>{children}</CodeBlock>,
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
              {m.role === 'user' ? <UserRound size={13} /> : <Sparkles size={13} />}
              {m.role === 'user' ? translate('ai:you') : translate('ai:assistant')}
              {!!item.elapsed_ms && (
                <span className="ai-duration">
                  {translate('ai:requestTime', { seconds: (item.elapsed_ms / 1000).toFixed(2) })}
                </span>
              )}
              {item.state === 'interrupted' ? translate('ai:responseInterrupted') : ''}
              {m.role === 'assistant' && m.content && (
                <button
                  type="button"
                  className="icon-button"
                  title={translate('ai:copyReply')}
                  aria-label={translate('ai:copyReply')}
                  onClick={() =>
                    void Clipboard.SetText(m.content).catch((e) => onError(errorMessage(e)))
                  }
                >
                  <Copy size={13} />
                </button>
              )}
              {m.role === 'assistant' &&
                item.state === 'complete' &&
                !m.tool_calls?.length &&
                !aiRunning(run) && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={translate('ai:fork')}
                    title={translate('ai:fork')}
                    disabled={busy}
                    onClick={() => onFork(item.seq)}
                  >
                    <GitBranch size={13} />
                  </button>
                )}
            </div>
            {item.summary && <ReasoningSummary text={item.summary} />}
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
            {!!m.tool_calls?.length && (
              <div className="ai-timeline" role="group" aria-label={translate('ai:timeline')}>
                {m.tool_calls.map((call) => (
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
                    executing={run?.id === item.run_id && run.tool_id === call.id}
                    busy={busy}
                    onDecide={onDecide}
                    onReview={onReview}
                  />
                ))}
              </div>
            )}
          </article>
        );
      })}
    </>
  );
}
