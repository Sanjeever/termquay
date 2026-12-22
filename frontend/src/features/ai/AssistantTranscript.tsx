import type useAssistantPanel from './useAssistantPanel';

import { t as translate } from '../../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import AIConversation, { ReasoningSummary } from './AIConversation';
import AIToolCall from './AIToolCall';
import type { AIRunView } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
const states: Record<string, string> = {
  get running() {
    return translate('ai:processing');
  },
  get awaiting_approval() {
    return translate('ai:awaitingApproval');
  },
  get compressing() {
    return translate('ai:compactingEarlierContext');
  },
};

function AIRequestStatus({ run, visible }: { run?: AIRunView; visible: boolean }) {
  useTranslation();
  const [now, setNow] = useState(Date.now);
  const started = run?.model_started_at || run?.tool_started_at || 0;
  useEffect(() => {
    if (!visible || !started) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [visible, started]);
  let label = states[run?.state || ''] || '';
  if (run?.pending?.call.name === 'ask_user') label = translate('ai:askOperator');
  if (run?.model_started_at && run.state === 'running') {
    const idle = now - (run.model_last_activity_at || started);
    label =
      run.live_summary && !run.live_text
        ? translate('ai:reasoningSummary')
        : !run.live_text
          ? translate('ai:waitingForModelResponse')
          : idle >= 30000
            ? translate('ai:waitingForModelToContinue')
            : translate('ai:responding');
  }
  const seconds = started ? Math.max(0, Math.floor((now - started) / 1000)) : 0;
  return (
    <div className="ai-status" role="status">
      {label}
      {started ? (
        <span aria-live="off">
          {' '}
          ·{' '}
          {run?.live_text || run?.live_summary || run?.tool_id
            ? translate('ai:elapsed')
            : translate('ai:waiting')}{' '}
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
        </span>
      ) : null}
    </div>
  );
}

export default function AssistantTranscript({
  model,
}: {
  model: ReturnType<typeof useAssistantPanel>;
}) {
  const {
    visible,
    onReview,
    ai,
    acceptTarget,
    setAcceptTarget,
    transcript,
    pinned,
    running,
    messages,
    targetChanged,
    pending,
    pendingInPage,
  } = model;

  return (
    <>
      {ai.page?.conversation.summary_through ? (
        <details className="ai-context-summary">
          <summary>{translate('ai:earlierContextCompacted')}</summary>
          <p>{ai.page.conversation.summary}</p>
        </details>
      ) : null}
      {targetChanged && (
        <div className="ai-target-change">
          <div>
            {translate('ai:originalDestination')}
            {ai.page!.conversation.target}
          </div>
          <div>
            {translate('ai:currentDestination')}
            {ai.page!.current_target}
          </div>
          <label>
            <input
              type="checkbox"
              checked={acceptTarget}
              onChange={(event) => setAcceptTarget(event.target.checked)}
            />
            {translate('ai:continueOnCurrentDestination')}
          </label>
        </div>
      )}
      <div
        ref={transcript}
        className="ai-transcript"
        aria-label={translate('ai:aIConversationHistory')}
        onScroll={(event) => {
          const host = event.currentTarget;
          pinned.current = host.scrollHeight - host.scrollTop - host.clientHeight < 48;
        }}
      >
        {ai.page?.has_more && (
          <button
            className="session-tool"
            disabled={ai.busy}
            onClick={() => void ai.loadPage(true)}
          >
            {translate('ai:earlierMessages')}
          </button>
        )}
        {ai.browsing && (
          <button
            className="session-tool"
            disabled={ai.busy}
            onClick={() => {
              pinned.current = true;
              void ai.loadPage(false);
            }}
          >
            {translate('ai:recentMessages')}
          </button>
        )}
        {ai.loading && (
          <p className="muted" role="status">
            {translate('ai:loading')}
          </p>
        )}
        <AIConversation
          onFork={(seq) => void ai.fork(seq)}
          messages={messages}
          run={ai.run}
          busy={ai.busy}
          onReview={targetChanged ? undefined : (p) => void onReview(p).catch(ai.setError)}
          onDecide={(approved, answer) => void ai.decide(approved, answer)}
          onError={ai.setError}
        />
        {!ai.browsing && ai.run?.live_summary && (
          <ReasoningSummary text={ai.run.live_summary} live />
        )}
        {!ai.browsing && ai.run?.live_text && (
          <article className="ai-message assistant">
            <div className="ai-message-role">{translate('ai:assistant')}</div>
            <div className="ai-stream-text">{ai.run.live_text}</div>
          </article>
        )}
      </div>
      {pending && !pendingInPage && (
        <AIToolCall
          call={pending.call}
          shell={pending.shell}
          pending
          active
          busy={ai.busy}
          onDecide={(approved, answer) => void ai.decide(approved, answer)}
        />
      )}
      <AIRequestStatus run={ai.run} visible={visible} />
      {ai.run && (ai.run.queued > 0 || ai.run.input_tokens > 0 || ai.run.output_tokens > 0) && (
        <div className="ai-status">
          {ai.run.queued > 0 &&
            translate(running ? 'ai:queued' : 'ai:undelivered', { count: ai.run.queued })}{' '}
          {(ai.run.input_tokens > 0 || ai.run.output_tokens > 0) &&
            translate('ai:usage', { input: ai.run.input_tokens, output: ai.run.output_tokens })}
        </div>
      )}
    </>
  );
}
