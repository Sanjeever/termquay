import { eventError, errorMessage } from '../../lib/errors.ts';
import { t as translate } from '../../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import Icon from '../../components/Icon';
import { ArrowUp, Square } from 'lucide-react';
import { Button } from '../../components/ui';
import SelectControl from '../../components/SelectControl';
import useAISettings from './useAISettings';
import { AIContext, type EditProposal } from './AIContext';
import { useAICompletion, type Completion } from './AICompletion';
import type { Draft } from '../files/fileDrafts';
import useAIConversation, { aiRunning } from './useAIConversation';
import AIConversation, { ReasoningSummary } from './AIConversation';
import AIHistory from './AIHistory';
import AILibraryDialog from './AILibraryDialog';
import { BookOpen, Layers } from 'lucide-react';
import { GetAILibrary } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { AIResource } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import AIToolCall from './AIToolCall';
import type { Reference } from '../../../bindings/github.com/Sanjeever/termquay/internal/ai/models';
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

export default function AIPanel({
  workspace,
  visible,
  configRevision,
  references,
  drafts,
  onAttach,
  onReview,
  onRemoveReference,
  onReferencesSent,
  onClose,
}: {
  workspace: string;
  visible: boolean;
  configRevision: number;
  references: Reference[];
  drafts: Draft[];
  onAttach(ref: Reference): void;
  onReview(proposal: EditProposal): Promise<void>;
  onRemoveReference(index: number): void;
  onReferencesSent(sent: Reference[]): void;
  onClose(): void;
}) {
  useTranslation();
  const ai = useAIConversation(workspace, visible, configRevision);
  const [text, setText] = useState('');
  const [attaching, setAttaching] = useState('');
  const [mode, setMode] = useState('investigate');
  const { settings } = useAISettings();
  const [profile, setProfile] = useState('');
  const [effort, setEffort] = useState<string>();
  const selected = profile ? settings?.profiles?.[profile] : settings;
  const levels: Record<string, string> = {
    low: translate('ai:low'),
    medium: translate('ai:medium'),
    high: translate('ai:high'),
  };
  function chooseProfile(name: string) {
    setProfile(name);
    setEffort(undefined);
  }
  const [history, setHistory] = useState(false);
  const [library, setLibrary] = useState(false);
  const [resources, setResources] = useState<AIResource[]>([]);
  const [resourceError, setResourceError] = useState('');
  useEffect(() => {
    if (!visible || library) return;
    let active = true;
    const request = GetAILibrary(workspace);
    request
      .then((value) => {
        if (!active) return;
        setResources(
          (value.items ?? []).filter((item) => item.kind === 'skill' || item.kind === 'prompt'),
        );
        setResourceError('');
      })
      .catch((reason) => {
        if (active) {
          setResources([]);
          setResourceError(errorMessage(reason));
        }
      });
    return () => {
      active = false;
      void request.cancel();
    };
  }, [workspace, visible, library]);
  const [acceptTarget, setAcceptTarget] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const running = aiRunning(ai.run);
  const messages = ai.page?.messages || [];
  const targetChanged = !!ai.page && ai.page.current_target !== ai.page.conversation.target;
  async function newConversation() {
    if (await ai.newConversation()) {
      setHistory(false);
      pinned.current = true;
    }
  }
  const skills = resources.filter((item) => item.kind === 'skill');
  const skill = text.startsWith('/skill:')
    ? skills.find((item) => item.name === text.split(/\s/u, 1)[0].slice(7))
    : undefined;
  const commands: Completion[] = [
    {
      label: '/skills',
      detail: translate('ai:browseSkills'),
      options: skills.map((item) => ({
        label: item.name,
        detail: item.description,
        insert: '/skill:' + item.name + ' ',
      })),
    },
    {
      label: '/model',
      detail: translate('ai:profile'),
      options: [
        {
          label: settings?.model ?? translate('ai:defaultProfile'),
          detail: translate('ai:defaultProfile'),
          choose: () => chooseProfile(''),
        },
        ...Object.entries(settings?.profiles ?? {}).map(([name, item]) => ({
          label: name,
          detail: item?.model ?? '',
          choose: () => chooseProfile(name),
        })),
      ],
    },
    ...(selected && selected.protocol !== 'messages'
      ? [
          {
            label: '/thinking',
            detail: translate('ai:effort'),
            options: [
              {
                label: translate('ai:defaultProfile'),
                detail: translate('ai:profile'),
                choose: () => setEffort(undefined),
              },
              { label: 'auto', detail: translate('ai:autoEffort'), choose: () => setEffort('') },
              ...Object.entries(levels).map(([level, name]) => ({
                label: level,
                detail: name,
                choose: () => setEffort(level),
              })),
            ],
          },
        ]
      : []),
    {
      label: '/mode',
      detail: translate('ai:mode'),
      options: [
        { label: 'ask', detail: translate('ai:modeAsk'), choose: () => setMode('ask') },
        {
          label: 'investigate',
          detail: translate('ai:modeInvestigate'),
          choose: () => setMode('investigate'),
        },
        { label: 'agent', detail: translate('ai:modeAgent'), choose: () => setMode('agent') },
      ],
    },
    {
      label: '/context',
      detail: translate('ai:source'),
      choose: () => setAttaching('resource_snapshot'),
    },
    { label: '/library', detail: translate('ai:library'), choose: () => setLibrary(true) },
    {
      label: '/resume',
      detail: translate('ai:conversationHistory'),
      choose: () => setHistory(true),
    },
    {
      label: '/new',
      detail: translate('ai:newConversation'),
      choose: () => void newConversation(),
    },
    ...resources.map((item) => ({
      label: '/' + item.kind + ':' + item.name,
      detail: item.description || translate('ai:prompt'),
      insert: '/' + item.kind + ':' + item.name + ' ',
    })),
  ];
  const completion = useAICompletion(
    input,
    text,
    setText,
    commands,
    drafts,
    setAttaching,
    visible && !running && !ai.busy && !history && !library,
  );
  useEffect(() => {
    setAcceptTarget(false);
  }, [ai.page?.conversation.id, ai.page?.current_target]);
  useEffect(() => {
    if (references.length) setHistory(false);
  }, [references]);
  useEffect(() => {
    if (!visible || history) return;
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [visible, history, references]);
  useEffect(() => {
    if (visible && pinned.current && !ai.browsing)
      transcript.current?.scrollTo({ top: transcript.current.scrollHeight });
  }, [visible, ai.run?.revision, ai.page, history, ai.browsing]);
  async function send(kind: 'steer' | 'follow_up' = 'steer') {
    if (!visible || ai.busy || ai.loading || (!text.trim() && !references.length)) return;
    if (completion.open || attaching) return;
    if (running) {
      if (!references.length && (await ai.queue(kind, text))) setText('');
      return;
    }
    const sent = references.slice();
    if (!selected) return;
    if (
      await ai.send(
        text,
        sent,
        acceptTarget,
        mode,
        profile,
        selected.protocol === 'messages' ? undefined : effort,
      )
    ) {
      setText('');
      setEffort(undefined);
      onReferencesSent(sent);
      pinned.current = true;
      input.current?.focus();
    }
  }
  const pending = ai.run?.pending;
  useEffect(() => {
    if (!visible || !pending?.token) return;
    setHistory(false);
    const frame = requestAnimationFrame(() =>
      transcript.current
        ?.querySelector('.ai-tool-call.pending')
        ?.scrollIntoView({ block: 'nearest' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [visible, pending?.token, ai.page]);
  const pendingInPage =
    pending &&
    messages.some(
      (item) =>
        item.run_id === ai.run?.id &&
        item.message.tool_calls?.some((call) => call.id === pending.call.id),
    );
  return (
    <section className="ai-panel" aria-label={translate('ai:aIAssistant')}>
      <header className="ai-panel-header">
        <strong>{translate('ai:aIAssistant')}</strong>
        <div>
          <button
            className="icon-button"
            aria-label={translate('ai:library')}
            title={translate('ai:library')}
            onClick={() => setLibrary(true)}
          >
            <BookOpen size={15} />
          </button>
          <button
            className="icon-button"
            aria-label={translate('ai:newConversation')}
            disabled={ai.busy || ai.loading}
            onClick={() => void newConversation()}
          >
            <Icon name="plus" width="15" />
          </button>
          <button
            className="icon-button"
            aria-label={translate('ai:conversationHistory')}
            aria-pressed={history}
            onClick={() => setHistory((value) => !value)}
          >
            <Icon name="list" width="15" />
          </button>
          <button
            className="icon-button"
            aria-label={translate('ai:collapseAIAssistant')}
            onClick={onClose}
          >
            <Icon name="close" width="15" />
          </button>
        </div>
      </header>
      {library && (
        <AILibraryDialog
          workspace={workspace}
          reply={
            [...messages].reverse().find((m) => m.message.role === 'assistant' && m.message.content)
              ?.message.content ?? ''
          }
          onClose={() => setLibrary(false)}
          onInsert={(value) => {
            setText((previous) =>
              /^\/(skill|prompt):/u.test(value)
                ? value + previous.replace(/^\/(skill|prompt):\S+\s*/u, '')
                : previous
                  ? previous + '\n' + value
                  : value,
            );
            setLibrary(false);
            setHistory(false);
          }}
        />
      )}
      {history ? (
        <AIHistory
          workspace={workspace}
          current={ai.run?.conversation_id}
          busy={ai.busy}
          operationError={errorMessage(eventError(ai))}
          onOpen={async (id) => {
            const ok = await ai.openConversation(id);
            if (ok) {
              setHistory(false);
              pinned.current = true;
            }
            return ok;
          }}
          onDelete={ai.deleteConversation}
        />
      ) : (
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
          <form
            className="ai-composer"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            {attaching && !running && (
              <AIContext
                key={attaching}
                initialSource={attaching}
                workspace={workspace}
                drafts={drafts}
                onAttach={onAttach}
                onClose={() => {
                  setAttaching('');
                  input.current?.focus();
                }}
                onError={ai.setError}
              />
            )}
            {!!references.length && (
              <div
                className="ai-pending-references"
                aria-label={translate('ai:pendingTerminalReferences')}
              >
                {references.map((reference, index) => (
                  <div className="ai-pending-reference" key={index}>
                    <details>
                      <summary>
                        {reference.label ||
                          translate('ai:terminal', { value1: reference.terminal.slice(0, 8) })}
                      </summary>
                      <pre>{reference.text}</pre>
                    </details>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={translate('ai:removeReference', { value1: index + 1 })}
                      onClick={() => onRemoveReference(index)}
                    >
                      <Icon name="close" width="12" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {resourceError && (
              <div role="alert" className="ai-error">
                {resourceError}
              </div>
            )}
            {skill && !running && (
              <details className="ai-selected-skill">
                <summary>
                  {translate('ai:skill')} · {skill.name}
                </summary>
                <p>{skill.description}</p>
                <pre>{skill.content}</pre>
              </details>
            )}
            {completion.menu}
            <textarea
              ref={input}
              aria-autocomplete="list"
              aria-controls={completion.controls}
              aria-activedescendant={completion.active}
              onBlur={completion.close}
              onClick={completion.close}
              disabled={ai.busy || !visible}
              aria-label={translate('ai:questionToSendToAI')}
              placeholder={translate('ai:askAboutThisHost')}
              rows={3}
              maxLength={32768}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                completion.update(event.currentTarget);
              }}
              onKeyDown={(event) => {
                if (completion.handleKey(event)) return;
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            <div className="ai-model-row">
              {running ? (
                <span>
                  {ai.run?.model}
                  {ai.run?.effort && ' · ' + levels[ai.run.effort]}
                </span>
              ) : (
                <>
                  <SelectControl
                    aria-label={translate('ai:profile')}
                    title={selected?.endpoint}
                    disabled={ai.busy}
                    value={profile}
                    onChange={(event) => chooseProfile(event.target.value)}
                  >
                    <option value="">{settings?.model}</option>
                    {profile && !selected && (
                      <option disabled value={profile}>
                        {profile}
                      </option>
                    )}
                    {Object.entries(settings?.profiles ?? {}).map(([name, item]) => (
                      <option key={name} value={name}>
                        {name} · {item?.model}
                      </option>
                    ))}
                  </SelectControl>
                  {selected && selected.protocol !== 'messages' && (
                    <SelectControl
                      aria-label={translate('ai:effort')}
                      title={translate('ai:effortHint')}
                      disabled={ai.busy}
                      value={effort ?? 'inherit'}
                      onChange={(event) =>
                        setEffort(event.target.value === 'inherit' ? undefined : event.target.value)
                      }
                    >
                      <option value="inherit">
                        {selected.effort
                          ? translate('ai:profileLevel', { level: levels[selected.effort] })
                          : translate('ai:autoEffort')}
                      </option>
                      {selected.effort && <option value="">{translate('ai:autoEffort')}</option>}
                      {Object.entries(levels).map(([key, name]) => (
                        <option key={key} value={key}>
                          {name}
                        </option>
                      ))}
                    </SelectControl>
                  )}
                </>
              )}
            </div>
            {!running && profile && !selected && (
              <div role="alert" className="ai-error">
                {translate('ai:missingProfile')}
              </div>
            )}
            <div className="ai-composer-actions">
              {!running && (
                <button
                  type="button"
                  className="session-tool"
                  disabled={!skills.length}
                  aria-label={translate('ai:browseSkills')}
                  title={translate('ai:browseSkills')}
                  onClick={() => completion.show('/skills ')}
                >
                  <Layers size={14} />
                  {translate('ai:skill')}
                </button>
              )}
              {!running && (
                <button
                  type="button"
                  className="session-tool"
                  aria-label={translate('ai:commands')}
                  title={translate('ai:commands')}
                  onClick={() => completion.show('/')}
                >
                  /
                </button>
              )}
              {!running && (
                <button
                  type="button"
                  className="session-tool"
                  aria-expanded={!!attaching}
                  aria-label={translate('ai:source')}
                  title={translate('ai:source')}
                  onClick={() => (attaching ? setAttaching('') : completion.show('@'))}
                >
                  {' '}
                  @{' '}
                </button>
              )}
              <SelectControl
                aria-label={translate('ai:mode')}
                value={running ? ai.run?.mode : mode}
                disabled={running || ai.busy}
                onChange={(event) => setMode(event.target.value)}
              >
                <option value="ask" title={translate('ai:modeAsk')}>
                  {translate('ai:ask')}
                </option>
                <option value="investigate" title={translate('ai:modeInvestigate')}>
                  {translate('ai:investigate')}
                </option>
                <option value="agent" title={translate('ai:modeAgent')}>
                  {translate('ai:agent')}
                </option>
              </SelectControl>
              {running ? (
                <>
                  <Button
                    type="submit"
                    size="sm"
                    variant="bordered"
                    isDisabled={ai.busy || !text.trim() || !!references.length}
                  >
                    {translate('ai:steer')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="bordered"
                    onPress={() => void send('follow_up')}
                    isDisabled={ai.busy || !text.trim() || !!references.length}
                  >
                    {translate('ai:followUp')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="bordered"
                    isDisabled={ai.busy}
                    onPress={() => void ai.stop()}
                  >
                    <Square size={12} aria-hidden />
                    {translate('ai:stop')}
                  </Button>
                </>
              ) : (
                <Button
                  type="submit"
                  size="sm"
                  color="primary"
                  isDisabled={
                    !visible ||
                    !selected ||
                    !!attaching ||
                    completion.open ||
                    ai.busy ||
                    ai.loading ||
                    (!text.trim() && !references.length) ||
                    (targetChanged && !acceptTarget)
                  }
                >
                  <ArrowUp size={14} aria-hidden />
                  {translate('ai:send')}
                </Button>
              )}
            </div>
          </form>
        </>
      )}
      {(errorMessage(eventError(ai)) || errorMessage(eventError(ai.run))) && (
        <div className="ai-error" role="alert">
          {errorMessage(eventError(ai)) || errorMessage(eventError(ai.run))}
          {errorMessage(eventError(ai)) && (
            <button className="session-tool" onClick={ai.retry}>
              {translate('ai:reload')}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
