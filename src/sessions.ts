import type { Session } from './protocol';
import { Option, Schema } from 'effect';
import { Role, RoomId } from './wire';

// The UI and its messages only need the labels and invitation, never a device token.
export const RoomInfo = Schema.Struct({
  deviceId: Schema.String,
  roomId: RoomId,
  role: Role,
  name: Schema.String,
  roomName: Schema.String,
  roomKey: Schema.String,
});
export type RoomInfo = typeof RoomInfo.Type;
export function roomInfo({ deviceId, roomId, role, name, roomName, roomKey }: Session): RoomInfo {
  return { deviceId, roomId, role, name, roomName, roomKey };
}

export function credentials(room: RoomInfo) {
  return readRooms().find(
    (saved) => saved.deviceId === room.deviceId && saved.roomId === room.roomId,
  )?.token;
}

const ACTIVE_SESSION_KEY = 'kueki-session';
const SAVED_ROOMS_KEY = 'kueki-rooms';

// Older sessions can authenticate before the first snapshot fills in their labels.
const stored = Schema.decodeUnknownOption(
  Schema.Struct({
    token: Schema.NonEmptyString,
    deviceId: Schema.NonEmptyString,
    role: Role,
    roomId: RoomId,
    name: Schema.optionalKey(Schema.String),
    roomName: Schema.optionalKey(Schema.String),
    roomKey: Schema.optionalKey(Schema.String),
  }),
);
function toSession(value: unknown): Session | null {
  const result = stored(value);
  return Option.isSome(result) ? { name: '', roomName: '', roomKey: '', ...result.value } : null;
}

function readStoredJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

export function readSession(): Session | null {
  return toSession(readStoredJson(ACTIVE_SESSION_KEY));
}

export function readRooms(): Session[] {
  const value = readStoredJson(SAVED_ROOMS_KEY);
  let rooms = Array.isArray(value) ? value.map(toSession).filter((room) => room !== null) : [];
  const active = readSession();
  if (active) rooms = [...rooms.filter((room) => room.roomId !== active.roomId), active];
  return rooms;
}

export function storeActive(session: Session | null) {
  if (session) localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(ACTIVE_SESSION_KEY);
}

export function storeRooms(rooms: Session[]) {
  localStorage.setItem(SAVED_ROOMS_KEY, JSON.stringify(rooms));
  return rooms;
}

export function sessionsEqual(left: Session, right: Session) {
  return (
    left.roomId === right.roomId &&
    left.roomName === right.roomName &&
    left.roomKey === right.roomKey &&
    left.deviceId === right.deviceId &&
    left.token === right.token &&
    left.name === right.name &&
    left.role === right.role
  );
}
