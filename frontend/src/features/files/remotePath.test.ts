import { expect, test } from 'vitest';
import { nativeDrivePath, sftpPath, windowsDirectoryCommand } from './remotePath';

test('Windows directory insertion uses literal paths and rejects cmd expansion', () => {
  expect(windowsDirectoryCommand('/D:/Two words', 'cmd')).toBe('cd /d "D:\\Two words"');
  expect(windowsDirectoryCommand("/C:/a'b[0]", 'pwsh')).toBe(
    "Set-Location -LiteralPath 'C:\\a''b[0]'",
  );
  for (const value of ['/C:/%TEMP%', '/D:/bad!', '/D:/x\rnext'])
    expect(windowsDirectoryCommand(value, 'cmd')).toBeUndefined();
  expect(windowsDirectoryCommand('/C:', 'other')).toBeUndefined();
  expect(windowsDirectoryCommand('/C:/name’withquote', 'pwsh')).toBeUndefined();
  expect(windowsDirectoryCommand('/C:/name\u001b', 'cmd')).toBeUndefined();
});

test('drive paths round trip without changing Unix filenames', () => {
  for (const path of ['/C:', '/D:/中文 目录', '/opt/dir\\name']) {
    expect(sftpPath(nativeDrivePath(path))).toBe(path);
  }
  expect(sftpPath('C:/Users')).toBe('/C:/Users');
  expect(sftpPath('C:relative')).toBe('C:relative');
});
