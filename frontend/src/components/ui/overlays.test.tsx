import { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { Modal, ModalBody, ModalContent, ModalHeader } from './dialog';
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownSection,
  DropdownTrigger,
} from './dropdown-menu';
import SelectControl from '../SelectControl';
import Tooltip from '../Tooltip';

test('menu sections keep dynamic keys and skip disabled or hidden actions', async () => {
  const user = userEvent.setup();
  const action = vi.fn();
  render(
    <Dropdown>
      <DropdownTrigger>
        <Tooltip content="File actions">
          <button>Open menu</button>
        </Tooltip>
      </DropdownTrigger>
      <DropdownMenu aria-label="File actions" onAction={action} disabledKeys={['delete']}>
        <DropdownItem key="delete">Delete</DropdownItem>
        <DropdownItem key="hidden" className="hidden">
          Hidden
        </DropdownItem>
        <DropdownSection title="Bookmarks" items={['/srv/a:b', '/srv/next']}>
          {(path) => <DropdownItem key={path}>{path}</DropdownItem>}
        </DropdownSection>
      </DropdownMenu>
    </Dropdown>,
  );
  await user.tab();
  await user.keyboard('{ArrowDown}');
  const item = await screen.findByRole('menuitem', { name: '/srv/a:b' });
  expect(screen.queryByRole('menuitem', { name: 'Hidden' })).toBeNull();
  expect(screen.getByRole('menuitem', { name: 'Delete' }).getAttribute('aria-disabled')).toBe(
    'true',
  );
  await waitFor(() => expect(document.activeElement).toBe(item));
  await user.keyboard('{Enter}');
  expect(action).toHaveBeenCalledWith('/srv/a:b');
  expect(screen.queryByRole('menu')).toBeNull();
});

test('select keeps empty options distinct from user values and submits the original value', async () => {
  const user = userEvent.setup();
  render(
    <form aria-label="Filters">
      <SelectControl name="tag" aria-label="Tag">
        <option value="">All</option>
        <option>__empty__</option>
      </SelectControl>
    </form>,
  );
  await user.click(screen.getByRole('button', { name: 'All Tag' }));
  await user.click(await screen.findByRole('option', { name: '__empty__' }));
  const form = screen.getByRole<HTMLFormElement>('form');
  expect(new FormData(form).getAll('tag')).toEqual(['__empty__']);
  await user.click(screen.getByRole('button', { name: '__empty__ Tag' }));
  await user.click(await screen.findByRole('option', { name: 'All' }));
  expect(new FormData(form).getAll('tag')).toEqual(['']);
});

test('a protected dialog ignores Escape while busy or composing and restores focus after dismissal', async () => {
  const user = userEvent.setup();
  function Example() {
    const [busy, setBusy] = useState(true);
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Start</button>
        <Modal isOpen={open} onClose={() => setOpen(false)} isKeyboardDismissDisabled={busy}>
          <ModalContent>
            <ModalHeader>Transfer</ModalHeader>
            <ModalBody>
              <button onClick={() => setBusy(false)}>Finish</button>
            </ModalBody>
          </ModalContent>
        </Modal>
      </>
    );
  }
  render(<Example />);
  const start = screen.getByRole('button', { name: 'Start' });
  await user.click(start);
  const dialog = await screen.findByRole('dialog', { name: 'Transfer' });
  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog')).toBe(dialog);
  await user.click(screen.getByRole('button', { name: 'Finish' }));
  fireEvent.keyDown(dialog, { key: 'Escape', isComposing: true });
  expect(screen.getByRole('dialog')).toBe(dialog);
  await user.keyboard('{Escape}');
  await waitFor(() => expect(document.activeElement).toBe(start));
  expect(screen.queryByRole('dialog')).toBeNull();
});
