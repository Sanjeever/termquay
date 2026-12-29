import type { RefObject } from 'react';
import type {
  SSHLayout,
  SSHRouteHop,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/app/models';
import type { Connection } from '../../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import type { Grant } from '../../../bindings/github.com/Sanjeever/termquay/internal/rdp/models';
import type { SSHWorkspaceHandle, SSHPanelState } from '../files/SSHWorkspace';
import type { RDPHandle, RDPOptions } from '../rdp/RDPView';
import type { LocalTerminalWorkspaceHandle } from '../terminal/LocalTerminalWorkspace';
import type { CommandAttention } from '../terminal/commandAttention';

export type Workspace = {
  /** Capability observations are valid only for their owning SSH instance. */
  remote?: {
    session: string;
    environment: import('../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models').RemoteEnvironment;
  };
  id: string;
  sessionID?: string;
  // Docker views and consoles belong to one verified SSH instance.
  docker?: { session: string; open: boolean; container?: string };
  route?: SSHRouteHop[];
  connection?: Connection;
  connectionID: string;
  name: string;
  state?: string;
  restore?: SSHLayout;
  restored?: boolean;
  rdp?: { connection: Connection; grant?: Grant; error?: unknown; options: RDPOptions };
  local?: {
    shell: string;
    kind: string;
    directory: string;
    hostname: string;
    renamed?: boolean;
    terminal: RefObject<LocalTerminalWorkspaceHandle>;
  };
  view?: RefObject<RDPHandle>;
  ssh?: RefObject<SSHWorkspaceHandle>;
  panels?: SSHPanelState;
  // Live tab identities for navigation. File content stays in the SSH workspace.
  tabs?: { active: string; files: string[]; terminals: string[] };
  dirty?: boolean;
  attention?: CommandAttention;
};
