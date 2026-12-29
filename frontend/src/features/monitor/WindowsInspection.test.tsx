import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import WindowsInspection from './WindowsInspection';

const api = vi.hoisted(() => ({ inspect: vi.fn(), change: vi.fn() }));
vi.mock('../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice', () => ({
  InspectWindows: api.inspect,
  ChangeWindowsServiceState: api.change,
}));

test('service changes require confirmation for the displayed workspace and service', async () => {
  const user = userEvent.setup();
  const service = { name: 'ExampleSvc', display_name: 'Example', state: 'Running', pid: 26 };
  api.inspect.mockImplementation((_workspace, query) =>
    Object.assign(
      Promise.resolve({
        items: query === 'service_logs' ? [{ message: 'Event recorded' }] : [service],
        truncated: false,
      }),
      { cancel: vi.fn() },
    ),
  );
  api.change.mockImplementation(() =>
    Object.assign(Promise.resolve({ exit_code: 0, error: '', stderr: '' }), { cancel: vi.fn() }),
  );
  render(
    <WindowsInspection
      workspace="one"
      target="editor@example"
      tab="services"
      initialOrder="cpu"
      environment={{
        os: 'windows',
        shell: 'powershell',
        pwsh: false,
        cmd: true,
        systemd: false,
        events: true,
        services: true,
        tcp: true,
        udp: true,
        unix_socket: false,
      }}
    />,
  );
  await user.click(await screen.findByRole('button', { name: 'ExampleSvc' }));
  expect(await screen.findByText(/Event recorded/)).toBeTruthy();
  await user.click(await screen.findByRole('button', { name: 'Restart' }));
  expect(screen.getByText(/editor@example/)).toBeTruthy();
  expect(api.change).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Confirm execution' }));
  expect(api.change).toHaveBeenCalledExactlyOnceWith('one', 'ExampleSvc', 'Running', 26, 'restart');
});
