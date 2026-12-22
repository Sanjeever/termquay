import { expect, test } from 'vitest';
import { matchFailedTargets } from './commandDraft';

const target = { id: 'old', name: 'Node', address: 'node.example:22' };
const live = { ...target, id: 'current' };

test('rerunning failures selects each original host once and skips successful hosts', () => {
  expect(
    matchFailedTargets(
      [
        { target, state_code: 'failed' },
        { target, state_code: 'check_failed' },
        { target: { ...target, id: 'other', address: 'other.example:22' }, state_code: 'done' },
      ],
      [live],
    ),
  ).toEqual({ selection: ['current'], missing: [] });
});

test('rerunning failures rejects ambiguous addresses and missing connection identities', () => {
  const failure = { target, state_code: 'nonzero_exit' };
  const unresolved = { selection: [], missing: ['Node'] };
  expect(matchFailedTargets([failure], [live, { ...live, id: 'another' }])).toEqual(unresolved);
  expect(
    matchFailedTargets([{ ...failure, target: { ...target, connection_id: 'saved' } }], [live]),
  ).toEqual(unresolved);
});
