import { Schema as S } from 'effect';

export const RoomId = S.String.check(S.isPattern(/^[a-f0-9]{64}$/));
export const Role = S.Literals(['baby', 'parent']);
export const Session = S.Struct({
  roomId: RoomId,
  roomName: S.String,
  deviceId: S.String,
  token: S.String,
  name: S.String,
  role: Role,
  roomKey: S.String,
});
export const Signal = S.Struct({
  kind: S.Literals(['offer', 'answer', 'ice', 'stop']),
  callId: S.String.check(S.isMaxLength(100)),
  reason: S.optionalKey(S.Literals(['stopped', 'interrupted'])),
  description: S.optionalKey(
    S.Struct({
      type: S.Literals(['offer', 'answer', 'pranswer', 'rollback']),
      sdp: S.optionalKey(S.String),
    }),
  ),
  candidate: S.optionalKey(
    S.Struct({
      candidate: S.optionalKey(S.String),
      sdpMid: S.optionalKey(S.NullOr(S.String)),
      sdpMLineIndex: S.optionalKey(S.NullOr(S.Number)),
      usernameFragment: S.optionalKey(S.NullOr(S.String)),
    }),
  ),
});
const credentials = {
  token: S.optionalKey(S.Unknown),
  locale: S.optionalKey(S.Unknown),
  deviceId: S.optionalKey(S.Unknown),
};
export const ClientFrame = S.fromJsonString(
  S.Union([
    S.Struct({ ...credentials, type: S.Literal('hello') }),
    S.Struct({
      ...credentials,
      type: S.Literal('heartbeat'),
      monitoring: S.Boolean,
      level: S.Finite,
    }),
    S.Struct({ ...credentials, type: S.Literal('noise') }),
    S.Struct({ ...credentials, type: S.Literal('signal'), target: S.String, payload: Signal }),
  ]),
);
export const Settings = S.Struct({
  alertAfterMs: S.Number,
  cooldownMs: S.Number,
  offlineAlertMs: S.Number,
  retentionMs: S.Number,
});
export const Device = S.Struct({
  id: S.String,
  name: S.String,
  role: Role,
  online: S.Boolean,
  monitoring: S.Boolean,
  level: S.Number,
  lastNoise: S.Number,
  sensitivity: S.Number,
  mutedBy: S.mutable(S.Array(S.String)),
  lastSeen: S.Number,
});
export const Alert = S.Struct({
  id: S.String,
  deviceId: S.String,
  name: S.String,
  kind: S.Literals(['noise', 'offline', 'paused']),
  at: S.Number,
});
export const snapshot = {
  settings: Settings,
  devices: S.mutable(S.Array(Device)),
  events: S.mutable(S.Array(Alert)),
};
export const State = S.Struct({
  type: S.Literal('state'),
  roomKey: S.optionalKey(S.String),
  roomName: S.optionalKey(S.String),
  ...snapshot,
  at: S.Number,
});
export const ServerFrame = S.fromJsonString(
  S.Union([
    State,
    S.Struct({ type: S.Literal('signal'), source: S.String, payload: Signal }),
    S.Struct({ type: S.Literal('error'), message: S.String }),
    S.Struct({ type: S.Literal('ready') }),
  ]),
);
export const Ice = S.Struct({
  iceServers: S.mutable(
    S.Array(
      S.Struct({
        urls: S.Union([S.String, S.mutable(S.Array(S.String))]),
        username: S.optionalKey(S.String),
        credential: S.optionalKey(S.String),
      }),
    ),
  ),
});
const Ok = S.Struct({ ok: S.Literal(true) });
const Access = S.Struct({ roomKey: S.String });
export const responses = {
  register: Session,
  state: State,
  ice: Ice,
  'remove-device': Access,
  'reset-invitation': Access,
  'rename-room': Ok,
  'rename-device': Ok,
  deactivate: Ok,
  'room-settings': Ok,
  sensitivity: Ok,
  mute: Ok,
  'clear-events': Ok,
  subscription: Ok,
  'test-push': Ok,
  role: Ok,
  leave: Ok,
};
