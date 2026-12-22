import type useTerminalState from './useTerminalState';
import type useTerminalRecording from './useTerminalRecording';
import type useTerminalInput from './useTerminalInput';

import { t as translate } from '../../i18n/index.ts';
import { message as uiMessage } from '../../i18n/messages.ts';
import { lazy, Suspense } from 'react';
import { Button } from '../../components/ui';
import TerminalSearch from './TerminalSearch';
import TmuxDialog from './TmuxDialog';
import Icon from '../../components/Icon';

const CommandIndexDialog = lazy(() => import('./CommandIndexDialog'));
const RecordingPlayer = lazy(() => import('./RecordingPlayer'));
export default function TerminalOverlays({
  view,
  recording,
  input,
}: {
  view: ReturnType<typeof useTerminalState>;
  recording: ReturnType<typeof useTerminalRecording>;
  input: ReturnType<typeof useTerminalInput>;
}) {
  const {
    id,
    workspace,
    demoOutput,
    tmuxSession,
    tmuxAttached,
    tmuxAvailable,
    onTmuxAttach,
    onTmuxUnbind,
    connected,
    terminal,
    search,
    searchOpen,
    searchQuery,
    locked,
    tmuxOpen,
    setTmuxOpen,
    commandIndexOpen,
    setCommandIndexOpen,
    commandEntries,
    powerShellReady,
    commandToken,
    integration,
  } = view;
  const { playback, setPlayback, keywordOpen, setKeywordOpen, keyword, setKeyword } = recording;
  const { completion, openIntegration, insert, closeSearch } = input;

  return (
    <>
      {searchOpen && search.current && (
        <TerminalSearch addon={search.current} initialQuery={searchQuery} onClose={closeSearch} />
      )}
      {playback && (
        <Suspense fallback={<div role="status">{translate('terminal:loadingPlayback')}</div>}>
          <RecordingPlayer
            terminal={playback === 'current' ? id : undefined}
            onClose={() => setPlayback(undefined)}
          />
        </Suspense>
      )}
      {commandIndexOpen && (
        <Suspense
          fallback={<div role="status">{translate('terminal:loadingThisSessionSCommands')}</div>}
        >
          <CommandIndexDialog
            entries={commandEntries}
            enabled={completion.enabled || powerShellReady}
            pending={!!commandToken.current}
            canEnable={!!connected && !locked && demoOutput === undefined}
            onEnable={() => {
              setCommandIndexOpen(false);
              openIntegration();
            }}
            onGoTo={(id) => integration.current?.goTo(id) || false}
            onOutput={(id) => {
              if (!integration.current) throw uiMessage('terminal:terminalClosed');
              return integration.current.outputText(id);
            }}
            onClose={() => setCommandIndexOpen(false)}
          />
        </Suspense>
      )}
      {keywordOpen && (
        <div className="terminal-search">
          <input
            aria-label={translate('terminal:temporaryHighlightKeywords')}
            placeholder={translate('terminal:highlightKeywords')}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            maxLength={128}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                setKeyword('');
                setKeywordOpen(false);
                terminal.current?.focus();
              }
            }}
          />
          <button
            className="icon-button"
            aria-label={translate('terminal:clearTemporaryHighlighting')}
            onClick={() => {
              setKeyword('');
              setKeywordOpen(false);
            }}
          >
            <Icon name="close" width="14" />
          </button>
        </div>
      )}
      {tmuxSession && (
        <div className="terminal-tmux">
          <span>tmux · {tmuxSession}</span>
          {(!tmuxAttached || connected === false) && (
            <Button
              size="sm"
              variant="light"
              isDisabled={!tmuxAvailable}
              onPress={() => {
                void onTmuxAttach?.(tmuxSession);
              }}
            >
              {translate('terminal:reattach')}
            </Button>
          )}
          <Button size="sm" variant="light" onPress={onTmuxUnbind}>
            {translate('terminal:unbind')}
          </Button>
        </div>
      )}
      {tmuxOpen && (
        <TmuxDialog
          workspace={workspace}
          onInsert={insert}
          onAttach={onTmuxAttach}
          onClose={() => setTmuxOpen(false)}
        />
      )}
    </>
  );
}
