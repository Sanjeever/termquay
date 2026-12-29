import Icon from '../../components/Icon';
import type { Connection } from '../../../bindings/github.com/Sanjeever/termquay/internal/store/models';
import type { RemoteEnvironment } from '../../../bindings/github.com/Sanjeever/termquay/internal/ssh/models';

export const platforms = {
  windows: 'Windows',
  darwin: 'macOS',
  linux: 'Linux',
  ubuntu: 'Ubuntu',
  debian: 'Debian',
  rocky: 'Rocky Linux',
  almalinux: 'AlmaLinux',
  centos: 'CentOS',
  rhel: 'Red Hat Enterprise Linux',
  fedora: 'Fedora',
  arch: 'Arch Linux',
  alpine: 'Alpine Linux',
  opensuse: 'openSUSE',
  freebsd: 'FreeBSD',
  openbsd: 'OpenBSD',
  netbsd: 'NetBSD',
  unix: 'Unix',
};

function known(value: string): value is keyof typeof platforms {
  return Object.prototype.hasOwnProperty.call(platforms, value);
}

export function detectedPlatform({
  os,
  distribution,
}: Pick<RemoteEnvironment, 'os' | 'distribution'>) {
  if (os === 'linux' && distribution) {
    if (distribution.startsWith('opensuse-')) return 'opensuse';
    if (
      known(distribution) &&
      !['windows', 'darwin', 'freebsd', 'openbsd', 'netbsd', 'unix'].includes(distribution)
    )
      return distribution;
  }
  return known(os) ? os : '';
}

const prefix = 'termquay.platform.';
function endpoint(c: Connection) {
  return JSON.stringify([c.host, c.port, c.jump_id || '', c.proxy_address || '', c.username]);
}
export function rememberPlatform(c: Connection, env: RemoteEnvironment) {
  if (!c.id || c.protocol !== 'ssh') return;
  const icon = detectedPlatform(env);
  if (icon) localStorage.setItem(prefix + c.id, endpoint(c) + '\n' + icon);
}
export function clearPlatformCache() {
  for (const key of Object.keys(localStorage))
    if (key.startsWith(prefix)) localStorage.removeItem(key);
}
export function cachedPlatform(c: Connection) {
  if (c.protocol !== 'ssh') return '';
  const cached = localStorage.getItem(prefix + c.id);
  if (!cached) return '';
  const [route, icon] = cached.split('\n');
  return route === endpoint(c) && known(icon) ? icon : '';
}

// Small monochrome silhouettes remain legible in both catalog densities.
function glyph(platform: keyof typeof platforms) {
  switch (platform) {
    case 'windows':
      return (
        <path d="M2 4.5 10.5 3.3V11H2zm10-1.4L22 1.7V11h-9.5zM2 13h8.5v7.7L2 19.5zm10.5 0H22v9.3l-9.5-1.4z" />
      );
    case 'darwin':
      return (
        <path d="M13 6c0-3 2-5 5-5 0 3-2 5-5 5zM21 8c-4 3-3 7 1 9-3 7-5 6-9 4-4 2-6 3-9-3C0 9 5 4 11 7c3 2 5-3 10 1z" />
      );
    case 'ubuntu':
      return (
        <g>
          <circle
            cx="12"
            cy="12"
            r="7"
            stroke="currentColor"
            strokeWidth="3"
            fill="none"
            strokeDasharray="11 3.66"
          />
          <circle cx="2" cy="12" r="2" />
          <circle cx="17" cy="3.3" r="2" />
          <circle cx="17" cy="20.7" r="2" />
        </g>
      );
    case 'debian':
      return (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          d="M14 22C0 18 2 2 13 2c11 0 10 15 1 14-7-1-5-10 1-8 3 1 2 5-1 4"
        />
      );
    case 'arch':
      return <path d="M12 1 1 22l8-4c0-7 6-7 6 0l8 4z" />;
    case 'linux':
      return (
        <path
          fillRule="evenodd"
          d="M12 1c-6 0-4 6-7 11l-3 6 3-1-2 4 6 1 3-2 3 2 6-1-2-4 3 1-3-6c-3-5-1-11-7-11zm-2 5a1 1 0 1 0 .1 0zm4 0a1 1 0 1 0 .1 0zm-5 3 3-1 3 1-3 2zm0 2q3 3 6 0c6 12-12 12-6 0z"
        />
      );
    default:
      return (
        <>
          <rect
            x="2"
            y="2"
            width="20"
            height="20"
            rx="5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <text x="12" y="17" textAnchor="middle" fontSize="14" fontWeight="700">
            {platforms[platform][0]}
          </text>
        </>
      );
  }
}

export default function PlatformIcon({
  connection,
  override,
}: {
  connection: Connection;
  override?: string;
}) {
  const name = override || cachedPlatform(connection);
  if (!known(name))
    return <Icon name={connection.protocol === 'rdp' ? 'desktop' : 'console'} width="17" />;
  return (
    <svg
      width="17"
      height="17"
      role="img"
      aria-label={platforms[name]}
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <title>{platforms[name]}</title>
      {glyph(name)}
    </svg>
  );
}
