import { eventError, errorMessage } from '../../lib/errors.ts';
import { t as translate } from '../../i18n/index.ts';
import Icon from '../../components/Icon';
import AIHistory from './AIHistory';
import AILibraryDialog from './AILibraryDialog';
import { BookOpen, History, MessageSquarePlus, Sparkles } from 'lucide-react';
import AssistantTranscript from './AssistantTranscript';
import AssistantComposer from './AssistantComposer';

import useAssistantPanel from './useAssistantPanel';
export default function AIPanel(props: Parameters<typeof useAssistantPanel>[0]) {
  const model = useAssistantPanel(props);
  const {
    workspace,
    onClose,
    ai,
    setText,
    history,
    setHistory,
    library,
    setLibrary,
    setFollowing,
    messages,
    newConversation,
  } = model;

  return (
    <section className="ai-panel" aria-label={translate('ai:aIAssistant')}>
      <header className="ai-panel-header">
        <strong>
          <Sparkles size={15} aria-hidden="true" />
          {translate('ai:aIAssistant')}
        </strong>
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
            title={translate('ai:newConversation')}
            disabled={ai.busy || ai.loading}
            onClick={() => void newConversation()}
          >
            <MessageSquarePlus size={15} aria-hidden="true" />
          </button>
          <button
            className="icon-button"
            aria-label={translate('ai:conversationHistory')}
            title={translate('ai:conversationHistory')}
            aria-pressed={history}
            onClick={() => setHistory((value) => !value)}
          >
            <History size={15} aria-hidden="true" />
          </button>
          <button
            className="icon-button"
            aria-label={translate('ai:collapseAIAssistant')}
            title={translate('ai:collapseAIAssistant')}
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
              setFollowing(true);
            }
            return ok;
          }}
          onDelete={ai.deleteConversation}
        />
      ) : (
        <>
          <AssistantTranscript model={model} />
          <AssistantComposer model={model} />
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
