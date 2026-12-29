export function drivePath(path: string) {
  return /^\/[a-z]:(?:\/|$)/i.test(path);
}

export function nativeDrivePath(path: string) {
  if (!drivePath(path)) return path;
  return path.slice(1).replace(/\//g, '\\') + (path.length === 3 ? '\\' : '');
}

export function sftpPath(path: string) {
  if (!/^\/?[a-z]:[\\/]/i.test(path)) return path;
  const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '');
  return normalized.startsWith('/') ? normalized : '/' + normalized;
}
