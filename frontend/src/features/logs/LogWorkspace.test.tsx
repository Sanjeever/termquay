import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import LogWorkspace from './LogWorkspace';

vi.mock('@wailsio/runtime', () => ({
  Events: { On: () => () => {}, Types: { Common: {} } },
}));
vi.mock('../../../bindings/github.com/Sanjeever/termquay/internal/app/appservice', () => ({
  ListLogViewPresets: () => Object.assign(Promise.resolve([]), { cancel: vi.fn() }),
}));
vi.mock('./LogSourcePane', () => ({
  default: ({ onRemove }: { onRemove(): void }) => (
    <button onClick={onRemove}>Remove source</button>
  ),
}));

test('log filters appear once a source is added and retain the query between sources', async () => {
  const user = userEvent.setup();
  render(<LogWorkspace open targets={[{ id: 'ws', name: 'Web', address: 'example.invalid' }]} />);
  const query = () =>
    screen.queryByRole<HTMLInputElement>('textbox', {
      name: 'Filter logs already read from all sources',
    });
  async function add(path: string) {
    await user.type(screen.getByRole('textbox', { name: 'File path' }), path);
    await user.click(screen.getByRole('button', { name: 'Add' }));
  }
  expect(query()).toBeNull();
  await add('/tmp/app.log');
  await user.type(
    screen.getByRole('textbox', { name: 'Filter logs already read from all sources' }),
    'timeout',
  );
  await user.click(screen.getByRole('button', { name: 'Remove source' }));
  expect(query()).toBeNull();
  await add('/tmp/service.log');
  expect(query()?.value).toBe('timeout');
});
