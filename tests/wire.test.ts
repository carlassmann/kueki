import { expect, test } from 'bun:test';
import { Option, Schema } from 'effect';
import { ClientFrame, ServerFrame, Session, Ice } from '../src/wire';
import { DEFAULT_ROOM_SETTINGS } from '../src/protocol';
import stack, { workerProps } from '../alchemy.run';

test('Alchemy isolates previews and locks the existing SQLite Worker', () => {
  expect(stack).toBeDefined();
  expect(() => workerProps('production')).toThrow('Production locked');
  expect(() => workerProps('prod')).toThrow('Choose preview');
  expect(() => workerProps('pr-1/production')).toThrow('Choose preview');
  const live = workerProps('production', true);
  expect(live.name).toBe('kueki');
  expect(live.workersDev).toEqual({ enabled: false, previewsEnabled: false });
  expect(live.env.ROOMS).toMatchObject({ name: 'ROOMS', className: 'Room', storage: 'sqlite' });
  expect(live.env.REGISTRATION_LIMITER).toMatchObject({
    namespaceId: '1001',
    simple: { limit: 30, period: 60 },
  });
  const preview = workerProps('pr-23');
  expect(preview.name).toBe('kueki-pr-23');
  expect(preview.env.REGISTRATION_LIMITER.namespaceId).toBe('1002');
  expect(preview.env.ROOMS.scriptName).toBeUndefined();
  expect(preview.assets).toEqual(live.assets);
  expect(Object.keys(preview.env)).toEqual(['ROOMS', 'REGISTRATION_LIMITER']);
});

test('current and rotated invitations retain the original SQLite room identity', () => {
  const roomId = 'a'.repeat(64);
  for (const roomKey of ['x'.repeat(24), `${roomId}.${'x'.repeat(24)}`]) {
    const device = {
      roomId,
      roomKey,
      roomName: 'Nursery',
      deviceId: 'phone',
      role: 'baby' as const,
      token: 'test',
      name: 'Crib',
    };
    expect(Schema.decodeUnknownSync(Session)(device)).toEqual(device);
    const state = {
      type: 'state' as const,
      roomKey,
      at: 1,
      devices: [],
      events: [],
      settings: DEFAULT_ROOM_SETTINGS,
    };
    expect(Schema.decodeUnknownSync(ServerFrame)(JSON.stringify(state))).toEqual(state);
  }
});

test('signaling preserves ICE nulls, SDP and stop reasons and rejects malformed frames', () => {
  for (const payload of [
    { kind: 'offer', callId: '1', description: { type: 'offer', sdp: 'v=0\\r\\n' } },
    {
      kind: 'ice',
      callId: '1',
      candidate: {
        candidate: 'candidate:1',
        sdpMid: null,
        sdpMLineIndex: 0,
        usernameFragment: null,
      },
    },
    { kind: 'stop', callId: '1', reason: 'interrupted' },
  ] as const) {
    const message = { type: 'signal' as const, target: 'phone', payload };
    expect(Schema.decodeUnknownSync(ClientFrame)(JSON.stringify(message))).toEqual(message);
  }
  const invalid = JSON.stringify({
    type: 'signal',
    target: 'phone',
    payload: { kind: 'ice', callId: 'x'.repeat(101) },
  });
  expect(Option.isNone(Schema.decodeUnknownOption(ClientFrame)(invalid))).toBe(true);
  expect(Option.isNone(Schema.decodeUnknownOption(ServerFrame)('{"type":"state"}'))).toBe(true);
  expect(Schema.is(Ice)({ iceServers: [{ urls: 123 }] })).toBe(false);
});
