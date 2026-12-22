import { forwardRef, useImperativeHandle } from 'react';
import { Button, ModalBody, ModalContent, ModalFooter, ModalHeader } from '../../components/ui';
import type { LocalShell } from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import { t } from '../../i18n';
import ErrorNotice from '../../components/ErrorNotice';
import Modal from '../../components/Modal';
import { type TerminalHandle } from './TerminalView';
import type { CommandAttention } from './commandAttention';
import useLocalWorkspace from './useLocalWorkspace';
import LocalWorkspaceToolbar from './LocalWorkspaceToolbar';
import LocalTerminalGrid from './LocalTerminalGrid';

export type LocalTerminalSession = {
  id: string;
  shell: string;
  kind: string;
  directory: string;
  hostname: string;
};
export type LocalTerminalWorkspaceHandle = TerminalHandle & {
  newTerminal(): void;
  closeTerminal(): void;
  workspaceAction(action: string): boolean;
  sessions(): (LocalTerminalSession & { ended: boolean })[];
};
export type LocalWorkspaceProps = {
  id: string;
  initial: LocalTerminalSession;
  shells: LocalShell[];
  visible: boolean;
  fontSize: number;
  onSelected(session: LocalTerminalSession): void;
  onStateChange(): void;
  onAttention(state?: CommandAttention): void;
  onActivate(): void;
  onSnippets(): void;
  onEmpty(): void;
};
const LocalTerminalWorkspace = forwardRef<LocalTerminalWorkspaceHandle, LocalWorkspaceProps>(
  function LocalTerminalWorkspace(props, ref) {
    const workspace = useLocalWorkspace(props);
    const {
      sessions,
      latest,
      panes,
      active,
      setMaximized,
      error,
      setError,
      closing,
      setClosing,
      count,
      current,
      showSession,
      select,
      openTerminal,
      splitTerminal,
      remove,
      closeTerminal,
      moveFocus,
      closingSession,
    } = workspace;
    useImperativeHandle(ref, () => ({
      ended: () => latest.current.every((session) => session.terminal.current?.ended()),
      action: (action) => current.terminal.current?.action(action),
      insert: (text) => current.terminal.current?.insert(text) ?? false,
      focus: () => current.terminal.current?.focus(),
      newTerminal: () => {
        void openTerminal();
      },
      closeTerminal,
      sessions: () =>
        latest.current.map((session) => ({
          ...session,
          ended: session.terminal.current?.ended() ?? false,
        })),
      workspaceAction(action) {
        if (action === 'switchPane') {
          const shown = panes.filter(Boolean);
          select(shown[(shown.indexOf(active) + 1) % shown.length]);
          return true;
        }
        if (action.startsWith('focusTerminal')) {
          moveFocus(action.slice('focusTerminal'.length));
          return true;
        }
        if (action === 'closeContent') {
          closeTerminal();
          return true;
        }
        if (action === 'newTerminal') {
          void openTerminal();
          return true;
        }
        if (action === 'splitTerminalRight' || action === 'splitTerminalDown') {
          void splitTerminal(action === 'splitTerminalRight' ? 'Right' : 'Down');
          return true;
        }
        if (action === 'maximizeTerminal') {
          if (count > 1) setMaximized((value) => !value);
          current.terminal.current?.focus();
          return true;
        }
        if (action === 'nextTerminal' || action === 'previousTerminal') {
          const index = sessions.findIndex((session) => session.id === active);
          const step = action === 'nextTerminal' ? 1 : -1;
          showSession(sessions[(index + sessions.length + step) % sessions.length].id);
          return true;
        }
        return false;
      },
    }));
    return (
      <div className="local-workspace">
        <LocalWorkspaceToolbar workspace={workspace} />
        <ErrorNotice message={error} onDismiss={() => setError('')} />
        <LocalTerminalGrid workspace={workspace} />
        <Modal isOpen={!!closingSession} onClose={() => setClosing('')} className="app-dialog">
          <ModalContent>
            <ModalHeader>{t('workspaces:confirmCloseLocalTerminals')}</ModalHeader>
            <ModalBody>
              <p>{t('workspaces:closingLocalTerminalsEndsSessions')}</p>
              <ul className="terminal-close-list">
                <li>
                  <strong>{closingSession?.shell}</strong>
                  <span>{closingSession?.directory}</span>
                </li>
              </ul>
            </ModalBody>
            <ModalFooter>
              <Button
                variant="light"
                onPress={() => {
                  setClosing('');
                  current.terminal.current?.focus();
                }}
              >
                {t('common:cancel')}
              </Button>
              <Button color="danger" onPress={() => remove(closing)}>
                {t('workspaces:closeTerminal')}
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </div>
    );
  },
);

export default LocalTerminalWorkspace;
