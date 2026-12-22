import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { demoConnections, demoGroups, demoLatency, demoPreferences } from '../../../e2e/demo/data';
import ConnectionCenter from './ConnectionCenter';

vi.mock('../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice', () => ({}));
vi.mock('./useConnectionLatency', () => ({
  default: () => ({ measurements: {}, refreshing: false, error: '', refresh: vi.fn() }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

test('open workspaces follow live tab changes while preserving the query and switching by identity', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
  const user = userEvent.setup();
  const onOpen = vi.fn();
  const view = (sessions: Record<string, string[]>) => (
    <ConnectionCenter
      connections={demoConnections}
      groups={demoGroups}
      preferences={demoPreferences}
      sessions={sessions}
      demoLatency={demoLatency}
      busy={false}
      loading={false}
      loadError=""
      active
      systemRDP={false}
      onOpen={onOpen}
      onNew={vi.fn()}
      onEdit={vi.fn()}
      onReload={vi.fn()}
    />
  );
  const [first, second] = demoConnections;
  const { rerender } = render(
    view({ [first.id]: ['Connected', 'Connected'], [second.id]: ['Disconnected'] }),
  );
  await user.click(screen.getByRole('button', { name: 'Open workspaces 2' }));
  const list = within(screen.getByRole('region', { name: 'Saved connections' }));
  expect(list.getByText('Connected ×2')).toBeDefined();
  expect(list.getByText('Disconnected')).toBeDefined();
  const search = screen.getByRole('textbox', { name: 'Search connections' });
  await user.type(search, first.host);
  expect(list.queryByText('Disconnected')).toBeNull();
  await user.click(list.getByRole('button', { name: 'Switch to ' + first.name }));
  expect(onOpen).toHaveBeenCalledWith(first);
  rerender(view({ [second.id]: ['Disconnected'] }));
  expect(screen.getByDisplayValue(first.host)).toBe(search);
  expect(list.queryByRole('button', { name: first.name })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(list.getByRole('button', { name: second.name })).toBeDefined();
});
