import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import type { Session, ServerMessage } from '../src/protocol.ts';

const previous = process.argv[2];
if (!previous) throw new Error('Pass the path to the previous Worker bundle.');
const directory = await mkdtemp(join(tmpdir(), 'kueki-upgrade-'));
const open = (path: string) =>
  new Miniflare({
    ...convertV4MiniflareOptions({
      name: 'kueki',
      modules: true,
      scriptPath: resolve(path),
      compatibilityDate: '2026-09-07',
      compatibilityFlags: ['nodejs_compat'],
      durableObjects: { ROOMS: { className: 'Room', useSQLite: true } },
      outboundService: () => {
        throw new Error('Upgrade check must stay local');
      },
    }),
    resourcePersistencePath: directory,
  });

let runtime = open(previous);
async function post<A>(path: string, body: object) {
  const result = await runtime.dispatchFetch(`http://localhost/api/${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  assert.equal(result.status, 200, path);
  return (await result.json()) as A;
}
type State = Extract<ServerMessage, { type: 'state' }>;
try {
  const baby = await post<Session>('register', { role: 'baby', name: 'Baby', roomName: 'Upgrade' });
  const parent = await post<Session>('register', {
    role: 'parent',
    name: 'Parent',
    roomKey: baby.roomKey,
  });
  await post('sensitivity', { ...parent, target: baby.deviceId, sensitivity: 3 });
  const { roomKey } = await post<{ roomKey: string }>('reset-invitation', parent);
  await runtime.dispose();

  runtime = open('.worker-build/index.js');
  const state = await post<State>('state', baby);
  assert.equal(state.roomName, 'Upgrade');
  assert.ok(state.roomKey === roomKey);
  assert.equal(state.devices.find((device) => device.id === baby.deviceId)?.sensitivity, 3);
  const second = await post<Session>('register', { role: 'parent', name: 'Second', roomKey });
  assert.ok(baby.roomId === second.roomId);
  assert.equal((await post<State>('state', parent)).devices.length, 3);
  await runtime.dispose();

  runtime = open(previous);
  assert.equal((await post<State>('state', second)).devices.length, 3);
  console.log('Existing devices, invitation and SQLite room survived upgrade and rollback.');
} finally {
  await runtime.dispose();
  await rm(directory, { recursive: true, force: true });
}
