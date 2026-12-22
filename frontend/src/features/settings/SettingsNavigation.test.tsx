import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import SettingsNavigation from './SettingsNavigation';

test('searches individual settings without switching the current section while typing', async () => {
  const user = userEvent.setup();
  const select = vi.fn();
  render(<SettingsNavigation section="appearance" onSelect={select} />);
  const input = screen.getByRole('textbox', { name: 'Search settings' });
  expect(
    screen.getAllByRole('button').filter((button) => button.hasAttribute('data-section')),
  ).toHaveLength(6);
  await user.type(input, 'webdav');
  expect(screen.getByRole('button', { name: /Data and backup WebDAV/ })).toBeDefined();
  expect(select).not.toHaveBeenCalled();
  await user.keyboard('{Enter}');
  expect(select).toHaveBeenCalledWith('backup');
  await user.click(input);
  await user.keyboard('{Escape}');
  expect(screen.getByRole('button', { name: 'General' }).getAttribute('aria-current')).toBe('page');
});

test('demo settings exclude unavailable categories and preserve keyboard navigation', async () => {
  const user = userEvent.setup();
  const select = vi.fn();
  render(<SettingsNavigation demo section="terminal" onSelect={select} />);
  const input = screen.getByRole('textbox', { name: 'Search settings' });
  await user.type(input, 'WebDAV');
  expect(screen.getByRole('status').textContent).toBe('No matching settings');
  await user.keyboard('{Escape}{ArrowDown}{End}');
  expect(select).toHaveBeenCalledWith('terminal');
});
