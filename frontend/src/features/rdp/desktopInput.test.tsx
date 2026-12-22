import { expect, test } from 'vitest';
import { desktopGeometry, routeMacCommand } from './desktopInput';

test('dynamic RDP sizes follow Retina density within a bounded frame', () => {
  expect(desktopGeometry(0, 0, 2)).toBeUndefined();
  expect(desktopGeometry(1280, 800, 2)).toEqual({ width: 2560, height: 1600, scale: 200 });
  expect(desktopGeometry(901, 600, 1)).toEqual({ width: 900, height: 600, scale: 100 });
  const large = desktopGeometry(3456, 2234, 2)!;
  expect(large.width % 2).toBe(0);
  expect(large.width * large.height).toBeLessThanOrEqual(3840 * 2160);
});

test('Command stays local or sends a balanced Control chord without waiting for keyup', () => {
  const host = document.createElement('div');
  const canvas = host.appendChild(document.createElement('canvas'));
  const sent: string[] = [];
  let remote = false;
  for (const type of ['keydown', 'keyup'] as const) {
    host.addEventListener(type, (event) => routeMacCommand(event, remote), true);
    host.addEventListener(type, (event) => sent.push(event.type + ':' + event.code));
  }
  function press(key: string, code: string, repeat = false) {
    canvas.dispatchEvent(
      new KeyboardEvent('keydown', { key, code, metaKey: true, bubbles: true, repeat }),
    );
  }
  press('Meta', 'MetaLeft');
  press('c', 'KeyC');
  expect(sent).toEqual([]);
  remote = true;
  press('Meta', 'MetaLeft');
  press('v', 'KeyV');
  press('v', 'KeyV', true);
  expect(sent).toEqual(['keydown:ControlLeft', 'keydown:KeyV', 'keyup:KeyV', 'keyup:ControlLeft']);
});
