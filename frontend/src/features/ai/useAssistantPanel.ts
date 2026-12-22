import { errorMessage } from '../../lib/errors.ts';
import { t as translate } from '../../i18n/index.ts';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState } from 'react';
import useAISettings from './useAISettings';
import { type EditProposal } from './AIContext';
import { useAICompletion, type Completion } from './AICompletion';
import type { Draft } from '../files/fileDrafts';
import useAIConversation, { aiRunning } from './useAIConversation';
import { GetAILibrary } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice';
import type { AIResource } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import type { Reference } from '../../../bindings/github.com/Sanjeever/termquay/internal/ai/models';

export default function useAssistantPanel({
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
  return {
    workspace,
    visible,
    references,
    drafts,
    onAttach,
    onReview,
    onRemoveReference,
    onClose,
    ai,
    text,
    setText,
    attaching,
    setAttaching,
    mode,
    setMode,
    settings,
    profile,
    effort,
    setEffort,
    selected,
    levels,
    chooseProfile,
    history,
    setHistory,
    library,
    setLibrary,
    resourceError,
    acceptTarget,
    setAcceptTarget,
    input,
    transcript,
    pinned,
    running,
    messages,
    targetChanged,
    newConversation,
    skills,
    skill,
    completion,
    send,
    pending,
    pendingInPage,
  };
}
