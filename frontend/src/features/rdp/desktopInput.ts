// One 4K frame is about 32 MiB before decoder and WebView copies.
const pixelBudget = 3840 * 2160;

export function desktopGeometry(width: number, height: number, ratio: number) {
  if (width < 320 || height < 240) return;
  const density = Math.min(
    Math.max(1, ratio),
    2,
    8192 / width,
    8192 / height,
    Math.sqrt(pixelBudget / (width * height)),
  );
  return {
    width: Math.max(200, Math.floor((width * density) / 2) * 2),
    height: Math.max(200, Math.floor(height * density)),
    scale: Math.max(100, Math.round(density * 100)),
  };
}

// WebKit may omit keyup for the letter in a Command chord. Emit a complete
// remote chord on keydown and leave the physical Command key on the Mac.
export function routeMacCommand(event: KeyboardEvent, remote: boolean) {
  if (['Control', 'Shift', 'Alt', 'AltGraph', 'CapsLock'].includes(event.key)) return;
  if (event.key !== 'Meta' && !event.metaKey) return;
  event.stopPropagation();
  if (!remote || event.key === 'Meta' || event.isComposing || !event.code) return;
  event.preventDefault();
  if (event.type !== 'keydown' || event.repeat) return;
  const target = event.composedPath()[0];
  if (!target) return;
  function send(type: 'keydown' | 'keyup', code: string, key: string, ctrlKey: boolean) {
    target.dispatchEvent(
      new KeyboardEvent(type, {
        key,
        code,
        ctrlKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
  }
  if (!event.ctrlKey) send('keydown', 'ControlLeft', 'Control', true);
  send('keydown', event.code, event.key, true);
  send('keyup', event.code, event.key, true);
  if (!event.ctrlKey) send('keyup', 'ControlLeft', 'Control', false);
}
