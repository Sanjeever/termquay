import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { demoConnections, demoGroups, demoLatency, demoPreferences } from '../../../e2e/demo/data';
import ConnectionCenter from './ConnectionCenter';

vi.mock('../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice', () => ({
  PuTTYImportAvailable: async () => false,
}));
vi.mock('./useConnectionLatency', () => ({
  default: () => ({ measurements: {}, refreshing: false, error: '', refresh: vi.fn() }),
}));

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('an empty catalog offers direct import, saved and temporary connections', async () => {
  const user = userEvent.setup();
  const onNew = vi.fn();
  render(
    <ConnectionCenter
      connections={[]}
      groups={[]}
      preferences={{}}
      sessions={{}}
      busy={false}
      loading={false}
      loadError=""
      active
      systemRDP={false}
      onOpen={vi.fn()}
      onNew={onNew}
      onEdit={vi.fn()}
      onReload={vi.fn()}
    />,
  );
  expect(screen.queryByRole('textbox', { name: 'Search connections' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'New connection' }));
  expect(onNew).toHaveBeenLastCalledWith(false);
  await user.click(screen.getByRole('button', { name: 'Quick connect' }));
  expect(onNew).toHaveBeenLastCalledWith(true);
  await user.click(screen.getByRole('button', { name: 'Import connections' }));
  expect(await screen.findByRole('dialog', { name: 'Import connections' })).toBeDefined();
});

test('open workspaces follow live tab changes while preserving the query and switching by identity', async () => {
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
    view({ [first.id]: ['connected', 'connected'], [second.id]: ['disconnected'] }),
  );
  await user.click(screen.getByRole('button', { name: 'Open workspaces 2' }));
  expect(screen.getByRole('heading', { name: 'Open workspaces' })).toBeDefined();
  const list = within(screen.getByRole('region', { name: 'Saved connections' }));
  expect(list.getByText('Connected ×2')).toBeDefined();
  expect(list.getByText('Disconnected')).toBeDefined();
  const search = screen.getByRole('textbox', { name: 'Search connections' });
  await user.type(search, first.host);
  expect(list.queryByText('Disconnected')).toBeNull();
  await user.click(list.getByRole('button', { name: 'Switch to ' + first.name }));
  expect(onOpen).toHaveBeenCalledWith(first);
  rerender(view({ [second.id]: ['disconnected'] }));
  expect(screen.getByDisplayValue(first.host)).toBe(search);
  expect(list.queryByRole('button', { name: first.name })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(list.getByRole('button', { name: second.name })).toBeDefined();
});
