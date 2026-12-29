import { expect, test } from 'vitest';
import {
  cachedPlatform,
  clearPlatformCache,
  detectedPlatform,
  rememberPlatform,
} from './PlatformIcon';

test('an observed platform is local to the saved SSH endpoint', () => {
  const c = {
    id: 'example',
    protocol: 'ssh',
    name: 'test',
    host: 'example.invalid',
    port: 22,
    username: 'user',
    credential_id: '',
    group_id: '',
  };
  rememberPlatform(c, {
    os: 'windows',
    shell: 'powershell',
    pwsh: false,
    cmd: true,
    services: true,
    tcp: true,
    udp: true,
    events: true,
    unix_socket: false,
    systemd: false,
  });
  expect(cachedPlatform(c)).toBe('windows');
  expect(cachedPlatform({ ...c, port: 2222 })).toBe('');
  expect(cachedPlatform({ ...c, jump_id: 'new' })).toBe('');
  expect(cachedPlatform({ ...c, protocol: 'rdp' })).toBe('');
  clearPlatformCache();
  expect(cachedPlatform(c)).toBe('');
  expect(detectedPlatform({ os: 'linux', distribution: 'opensuse-leap' })).toBe('opensuse');
  expect(detectedPlatform({ os: 'linux', distribution: 'windows' })).toBe('linux');
});
