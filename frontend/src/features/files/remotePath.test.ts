import { expect, test } from 'vitest';
import { nativeDrivePath, sftpPath } from './remotePath';

test('drive paths round trip without changing Unix filenames', () => {
  for (const path of ['/C:', '/D:/中文 目录', '/opt/dir\\name']) {
    expect(sftpPath(nativeDrivePath(path))).toBe(path);
  }
  expect(sftpPath('C:/Users')).toBe('/C:/Users');
  expect(sftpPath('C:relative')).toBe('C:relative');
});
