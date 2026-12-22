import { test } from 'vitest';
import { strict as assert } from 'node:assert';
import { catalogConnections, catalogScopes } from './catalog.ts';
import type {
  Connection,
  ConnectionPreference,
  Group,
} from '../../../bindings/github.com/Sanjeever/termquay/internal/store/models';

const connections = [
  {
    id: 'a',
    name: '节点 10',
    host: 'host10',
    port: 22,
    username: 'admin',
    group_id: 'child',
    protocol: 'ssh',
  },
  {
    id: 'b',
    name: '节点 2',
    host: 'host2',
    port: 3389,
    username: 'operator',
    group_id: '',
    protocol: 'rdp',
  },
  {
    id: 'c',
    name: '节点 3',
    host: 'host3',
    port: 22,
    username: 'admin',
    group_id: 'parent',
    protocol: 'ssh',
  },
] as Connection[];
const groups = [
  { id: 'parent', name: '生产', parent_id: '' },
  { id: 'child', name: '应用', parent_id: 'parent' },
] as Group[];
const preferences = {
  a: { favorite: true, environment: '', last_connected: '2026-11-01T00:00:00Z' },
  b: { favorite: false, environment: '', last_connected: '2026-11-02T00:00:00Z' },
} as Record<string, ConnectionPreference>;
const scope = { view: 'all', group: '', protocol: 'all', search: '', sort: 'name' as const };
const ids = (values: Connection[]) => values.map((c) => c.id);

test('open workspaces include disconnected tabs, count each saved connection once and support search', () => {
  const scopes = catalogScopes(connections, preferences, {
    a: ['Connected', 'Connecting'],
    b: [],
    c: ['Disconnected'],
    temporary: ['Connected'],
  });
  assert.equal(scopes.favorites, 1);
  assert.equal(scopes.recent, 2);
  assert.deepEqual(ids(scopes.opened), ['a', 'c']);
  assert.deepEqual(
    ids(catalogConnections(scopes.opened, groups, preferences, { ...scope, search: 'host3' })),
    ['c'],
  );
  assert.deepEqual(catalogScopes(connections, preferences, {}).opened, []);
});

test('port sorts numerically and address sorting does not combine port numbers', () => {
  const values = [
    { ...connections[0], name: 'same', host: 'same', port: 2222 },
    { ...connections[1], name: 'same', host: 'same', port: 22 },
  ];
  assert.deepEqual(ids(catalogConnections(values, groups, {}, { ...scope, sort: 'port' })), [
    'b',
    'a',
  ]);
  assert.deepEqual(ids(catalogConnections(values, groups, {}, { ...scope, sort: 'address' })), [
    'a',
    'b',
  ]);
});

test('范围、子分组、协议与检索字段可组合', () => {
  assert.deepEqual(
    ids(
      catalogConnections(connections, groups, preferences, {
        ...scope,
        group: 'parent',
        protocol: 'ssh',
        search: '应用',
      }),
    ),
    ['a'],
  );
  assert.deepEqual(
    ids(
      catalogConnections(connections, groups, preferences, {
        ...scope,
        view: 'favorite',
        search: 'admin',
      }),
    ),
    ['a'],
  );
  assert.deepEqual(
    ids(
      catalogConnections(connections, groups, preferences, {
        ...scope,
        group: 'ungrouped',
        search: '3389',
      }),
    ),
    ['b'],
  );
});
test('自然排序、地址排序及缺失最近记录顺序稳定且不修改源数据', () => {
  assert.deepEqual(ids(catalogConnections(connections, groups, preferences, scope)), [
    'b',
    'c',
    'a',
  ]);
  assert.deepEqual(
    ids(catalogConnections(connections, groups, preferences, { ...scope, sort: 'address' })),
    ['b', 'c', 'a'],
  );
  assert.deepEqual(
    ids(
      catalogConnections(connections, groups, preferences, {
        ...scope,
        sort: 'name',
        descending: true,
      }),
    ),
    ['a', 'c', 'b'],
  );
  assert.deepEqual(
    ids(catalogConnections(connections, groups, preferences, { ...scope, sort: 'username' })),
    ['c', 'a', 'b'],
  );
  assert.deepEqual(
    ids(catalogConnections(connections, groups, preferences, { ...scope, sort: 'protocol' })),
    ['b', 'c', 'a'],
  );
  assert.deepEqual(
    ids(catalogConnections(connections, groups, preferences, { ...scope, sort: 'recent' })),
    ['b', 'a', 'c'],
  );
  assert.deepEqual(
    ids(
      catalogConnections(connections, groups, preferences, {
        ...scope,
        view: 'recent',
        sort: 'recent',
      }),
    ),
    ['b', 'a'],
  );
  assert.deepEqual(ids(connections), ['a', 'b', 'c']);
});
