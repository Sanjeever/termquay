export const loadSSHWorkspace = () => import('../features/files/SSHWorkspace');
export const loadLocalTerminalWorkspace = () =>
  import('../features/terminal/LocalTerminalWorkspace');
export const loadRDPView = () => import('../features/rdp/RDPView');
export const commandTasksTabID = 'multi-host-operations';
export const agentTabID = 'agent-investigations';
export const logsTabID = 'multi-source-logs';
export const dockerTabID = 'docker';
export const filesTabID = 'file-transfers';
