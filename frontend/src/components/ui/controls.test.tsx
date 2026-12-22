import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { Button, Input, Progress, Switch } from './controls';

test('a form only submits through its submit action and rejects a second press while busy', async () => {
  const user = userEvent.setup();
  const submit = vi.fn();
  const cancel = vi.fn();
  function Example() {
    const [busy, setBusy] = useState(false);
    return (
      <>
        <form
          id="example"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
            setBusy(true);
          }}
        >
          <Button onPress={cancel}>Cancel</Button>
        </form>
        <Button type="submit" form="example" isLoading={busy}>
          Save
        </Button>
      </>
    );
  }
  render(<Example />);
  await user.tab();
  await user.keyboard('{Enter}');
  expect(cancel).toHaveBeenCalledOnce();
  expect(submit).not.toHaveBeenCalled();
  const save = screen.getByRole('button', { name: 'Save' });
  await user.click(save);
  expect(save.getAttribute('aria-busy')).toBe('true');
  await user.click(save);
  expect(submit).toHaveBeenCalledOnce();
});

test('native constraint validation exposes the localized error without discarding the draft', async () => {
  const user = userEvent.setup();
  render(
    <form aria-label="Connection">
      <Input
        name="port"
        label="Port"
        type="number"
        min={1}
        max={65535}
        isRequired
        errorMessage="Invalid port"
      />
      <Button type="submit">Connect</Button>
    </form>,
  );
  const port = screen.getByRole('spinbutton', { name: 'Port' });
  await user.type(port, '0');
  await user.click(screen.getByRole('button', { name: 'Connect' }));
  expect(port.getAttribute('aria-invalid')).toBe('true');
  expect(port.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
  expect(screen.getByDisplayValue('0')).toBe(port);
  await user.clear(port);
  await user.type(port, '22');
  expect(screen.queryByRole('alert')).toBeNull();
  const form = screen.getByRole<HTMLFormElement>('form');
  expect(form.checkValidity()).toBe(true);
  expect(new FormData(form).get('port')).toBe('22');
});

test('clearing a controlled filter returns keyboard focus to its input', async () => {
  const user = userEvent.setup();
  function Filter() {
    const [query, setQuery] = useState('');
    return (
      <Input
        aria-label="Filter"
        value={query}
        onValueChange={setQuery}
        isClearable
        onClear={() => setQuery('')}
      />
    );
  }
  render(<Filter />);
  const input = screen.getByRole('textbox', { name: 'Filter' });
  await user.type(input, 'development');
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(screen.getByDisplayValue('')).toBe(input);
  expect(document.activeElement).toBe(input);
  expect(screen.queryByRole('button')).toBeNull();
});

test('the switch exposes its checked state and respects disabled settings', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  const { rerender } = render(
    <Switch isSelected={false} onValueChange={change}>
      Compact
    </Switch>,
  );
  const control = screen.getByRole('switch', { name: 'Compact', checked: false });
  await user.tab();
  await user.keyboard(' ');
  expect(change).toHaveBeenCalledWith(true);
  rerender(
    <Switch isSelected isDisabled onValueChange={change}>
      Compact
    </Switch>,
  );
  expect(screen.getByRole('switch', { name: 'Compact', checked: true })).toBe(control);
  fireEvent.click(control);
  expect(change).toHaveBeenCalledOnce();
});

test('an unknown download size does not report zero progress', () => {
  const { rerender } = render(<Progress aria-label="Download" isIndeterminate value={0} />);
  const progress = screen.getByRole('progressbar', { name: 'Download' });
  expect(progress.hasAttribute('value')).toBe(false);
  rerender(<Progress aria-label="Download" value={61} />);
  expect(progress.getAttribute('value')).toBe('61');
});
