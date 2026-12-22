import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import TaskCenter from './TaskCenter';

test('the task center routes live transfers, inspection results and failed backups to their owners', async () => {
  const user = userEvent.setup();
  const transfers = vi.fn();
  const history = vi.fn();
  const backup = vi.fn();
  render(
    <TaskCenter
      transfers={{
        running: 1,
        waiting: 0,
        failed: 0,
        speed: 2048,
        summary: '1 running',
        error: '',
      }}
      runs={{
        error: '',
        active: 1,
        waiting: 1,
        items: [
          {
            id: 'run-8',
            name: 'Inspect cluster',
            state: '',
            state_code: 'awaiting_confirmation',
            started_at: 1,
            finished_at: 0,
            completed: 3,
            total: 6,
            revision: 5,
            saved: false,
          },
        ],
      }}
      backup={{ status: undefined, error: 'Backup unavailable' }}
      expanded={false}
      onTransfers={transfers}
      onHistory={history}
      onBackup={backup}
    />,
  );
  const trigger = screen.getByRole('button', { name: /Task center/ });
  expect(trigger.textContent).toContain('1 awaiting confirmation');
  await user.click(trigger);
  const panel = within(screen.getByRole('dialog', { name: 'Task center' }));
  await user.click(panel.getByRole('button', { name: /Inspect cluster.*3\/6/ }));
  expect(history).toHaveBeenCalledWith('run-8');
  await user.click(trigger);
  await user.click(screen.getByRole('button', { name: /Backup unavailable/ }));
  expect(backup).toHaveBeenCalledOnce();
  await user.click(trigger);
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Transfers/ }));
  expect(transfers).toHaveBeenCalledWith(true);
});
