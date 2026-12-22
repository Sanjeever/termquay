import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import AIToolCall from './AIToolCall';

test('pending scripts show their exact content before a decision and cannot be approved twice while busy', async () => {
  const user = userEvent.setup();
  const decide = vi.fn();
  const script = 'pwd';
  const call = {
    id: 'task',
    name: 'exec',
    arguments: JSON.stringify({ script, timeout_seconds: 30 }),
  };
  const request = { call, pending: true, active: true, onDecide: decide };
  const { rerender } = render(<AIToolCall {...request} busy={false} />);
  expect(screen.getByText(script).closest('details')?.open).toBe(true);
  const approve = screen.getByRole('button', { name: 'Approve execution' });
  expect(decide).not.toHaveBeenCalled();
  await user.click(approve);
  expect(decide).toHaveBeenCalledWith(true);
  rerender(<AIToolCall {...request} busy />);
  await user.click(approve);
  await user.click(screen.getByRole('button', { name: 'Deny' }));
  expect(decide).toHaveBeenCalledOnce();
  rerender(<AIToolCall {...request} pending={false} busy={false} />);
  expect(screen.queryByRole('button', { name: 'Approve execution' })).toBeNull();
});
