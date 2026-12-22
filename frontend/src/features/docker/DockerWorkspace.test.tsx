import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import DockerWorkspace, { type DockerTarget } from './DockerWorkspace';

const api = vi.hoisted(() => ({ list: vi.fn(), inspect: vi.fn(), stats: vi.fn() }));
vi.mock('../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice', () => ({
  ListContainers: api.list,
  InspectContainer: api.inspect,
  ReadContainerStats: api.stats,
  ChangeContainerState: vi.fn(),
  CloseContainerTerminal: vi.fn(),
  OpenContainerTerminal: vi.fn(),
  SetDockerSocket: vi.fn(),
  StartTunnel: vi.fn(),
}));
vi.mock('@wailsio/runtime', () => ({
  Events: {
    On: () => () => {},
    Types: { Common: {} },
  },
}));
vi.mock('../terminal/TerminalView', () => ({ default: () => null }));
vi.mock('../logs/LogSourcePane', () => ({ default: () => null }));

const firstHost: DockerTarget = { id: 'host-1', name: 'First', address: 'user@first.invalid:22' };
const containers = ['web', 'worker'].map((name, index) => ({
  id: `container-${index + 1}`,
  name,
  image: 'app:latest',
  state: 'running',
  status: 'Up',
  project: '',
  ports: [],
}));
function response<T>(value: T) {
  return Object.assign(Promise.resolve(value), { cancel: vi.fn() });
}
function setup() {
  const props = {
    initialTarget: firstHost,
    live: true,
    onBack: vi.fn(),
    open: true,
    fontSize: 14,
    onDirectory: vi.fn(),
    onSocketSaved: vi.fn(),
    onError: vi.fn(),
  };
  return { props, ...render(<DockerWorkspace {...props} />) };
}
function tab(name: string) {
  return within(screen.getByRole('navigation', { name: 'Container views' })).getByRole('button', {
    name,
  });
}
async function loaded() {
  await screen.findByRole('region', { name: 'web' });
  await waitFor(() => expect(api.inspect).toHaveBeenCalled());
}

beforeEach(() => {
  vi.resetAllMocks();
  api.list.mockImplementation(() => response(containers));
  api.inspect.mockImplementation(() =>
    response({
      mounts: [],
      tty: false,
      health: '',
      health_log: '',
      exit_code: 0,
      oom_killed: false,
      error: '',
      finished_at: '',
      restart_count: 0,
    }),
  );
  api.stats.mockImplementation(() => response({ time: new Date().toISOString() }));
});

test.each(['Logs', 'Terminal', 'Mounts and ports'])(
  '%s remains selected without reloading containers while switching away and back',
  async (name) => {
    const user = userEvent.setup();
    const { props, rerender } = setup();
    await loaded();
    await user.click(tab(name));
    const listCalls = api.list.mock.calls.length;
    const detailCalls = api.inspect.mock.calls.length;

    for (const open of [false, true]) {
      rerender(<DockerWorkspace {...props} open={open} />);
      expect(tab(name).getAttribute('aria-current')).toBe('page');
      expect(api.list).toHaveBeenCalledTimes(listCalls);
      expect(api.inspect).toHaveBeenCalledTimes(detailCalls);
    }
  },
);

test('disconnect keeps cached containers and stops refresh', async () => {
  const { props, rerender } = setup();
  await loaded();
  const calls = api.list.mock.calls.length;
  rerender(<DockerWorkspace {...props} live={false} />);
  expect(screen.getByRole('region', { name: 'web' })).toBeDefined();
  expect(screen.getByRole('button', { name: 'Refresh' }).hasAttribute('disabled')).toBe(true);
  expect(api.list.mock.calls).toHaveLength(calls);
});
