export function drivePath(path: string) {
  return /^\/[a-z]:(?:\/|$)/i.test(path);
}

export function windowsDirectoryCommand(path: string, shell: string) {
  if (
    !drivePath(path) ||
    /["\r\n\0]/.test(path) ||
    [...path].some((char) => char.charCodeAt(0) < 32)
  )
    return;
  const value = nativeDrivePath(path);
  if (shell === 'cmd' && !/[%!]/.test(value)) return 'cd /d "' + value + '"';
  if ((shell === 'powershell' || shell === 'pwsh') && !/[‘’‚‛]/.test(value))
    return "Set-Location -LiteralPath '" + value.replace(/'/g, "''") + "'";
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
