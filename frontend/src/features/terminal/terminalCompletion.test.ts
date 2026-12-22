import { test } from 'vitest';
import { strict as assert } from 'node:assert';
import { commandContext, pathCandidates } from './terminalCompletion.ts';

function context(line: string, cursor = line.length) {
  return commandContext({
    line,
    cursor,
    shell: 'zsh',
    sequence: 1,
    directory: '/work dir',
    home: '/home/user',
  });
}
test('command names and options stay with the shell', () => {
  assert.equal(context('ls').path, undefined);
  assert.equal(context('ls -l').path, undefined);
  assert.equal(context('cd ~/src').directoriesOnly, true);
});
test('路径保留引号、空格、尾部内容和当前词替换范围', () => {
  const line = "cat 'file na' other.txt",
    value = context(line, 12);
  assert.equal(value.path?.prefix, 'file na');
  assert.equal(value.from, 4);
  assert.equal(value.to, 13);
  assert.equal(
    pathCandidates(value, [{ name: "file name's.txt", directory: false }])[0].text,
    "'file name'\\''s.txt' ",
  );
  assert.equal(
    pathCandidates(context('cat '), [{ name: '-danger', directory: false }])[0].text,
    './-danger ',
  );
  assert.equal(context('cd ~/lo').path?.directory, '/home/user/');
  assert.equal(
    pathCandidates(context('cd ~/lo'), [{ name: 'log dir', directory: true }])[0].text,
    "~/'log dir/'",
  );
});
test('命令替换、注释和未展开的变量不生成动态查询', () => {
  assert.ok(context('cat $(printf secret)').unsupported);
  assert.ok(context('ls # comment').unsupported);
  assert.equal(context('cat "$HOME/fi').path, undefined);
});
