import { Message, SessionAction } from './ui/model';
import { Command } from 'effect/ui';
import { Effect, Schema } from 'effect';
import { translate } from './intl/standalone';
import type { Session } from './protocol';
import {
  readRooms,
  readSession,
  storeActive,
  storeRooms,
  sessionsEqual,
  roomInfo,
  credentials,
  RoomInfo,
} from './sessions';
import { route, visit } from './navigation';
import { MonitorApi } from './connection';
import { errorMessage } from './format';
import type { Send } from './ui/view';

export function sessionsChanged(send: Send) {
  const session = readSession();
  send(
    Message.SessionsChanged({
      session: session && roomInfo(session),
      rooms: readRooms().map(roomInfo),
    }),
  );
}
export function refreshSession(send: Send, value: Session) {
  const current = readSession();
  if (
    !current ||
    current.deviceId !== value.deviceId ||
    current.role !== value.role ||
    sessionsEqual(current, value)
  )
    return;
  storeRooms([...readRooms().filter((r) => r.roomId !== value.roomId), value]);
  storeActive(value);
  sessionsChanged(send);
}
export function remember(value: Session | null, previous: RoomInfo | null) {
  const rooms = readRooms();
  storeRooms(
    value
      ? [...rooms.filter((r) => r.roomId !== value.roomId), value]
      : rooms.filter((r) => r.deviceId !== previous?.deviceId),
  );
  storeActive(value);
}
export class ChangeSession extends Command.Service<ChangeSession>()('kueki/ChangeSession', {
  args: {
    session: Schema.NullOr(RoomInfo),
    watch: Schema.Number,
    action: SessionAction,
    removed: Schema.Boolean,
  },
  success: Message,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* MonitorApi;
      return ({ session, watch, action, removed }) => {
        const dialog = action._tag === 'SwitchRole' || action._tag === 'Leave';
        const deactivate = () =>
          session
            ? api
                .request('deactivate', session)
                .pipe(Effect.catch((e) => (e.status === 401 ? Effect.void : Effect.fail(e))))
            : Effect.void;
        return Effect.gen(function* () {
          const denied = () => new Error(translate()('app.accessRemoved'));
          let location = route();
          switch (action._tag) {
            case 'Activate': {
              const { room } = action;
              const state = yield* api.request('state', room);
              const own = state.devices.find((d) => d.id === room.deviceId);
              const token = credentials(room);
              if (!own || !token) return yield* Effect.fail(denied());
              if (room.deviceId !== session?.deviceId) yield* deactivate();
              remember(
                {
                  ...room,
                  token,
                  name: own.name,
                  roomName: state.roomName || room.roomName,
                  roomKey: state.roomKey || room.roomKey,
                },
                session,
              );
              location = visit('/app', true);
              break;
            }
            case 'Add':
              yield* deactivate();
              storeActive(null);
              location = visit(action.to + action.hash);
              break;
            case 'Forget':
              storeRooms(readRooms().filter((r) => r.deviceId !== action.room.deviceId));
              break;
            case 'SwitchRole': {
              const token = session && credentials(session);
              if (!session || !token) return yield* Effect.fail(denied());
              const role = session.role === 'baby' ? 'parent' : 'baby';
              yield* api.request('role', { ...session, role });
              remember({ ...session, token, role }, session);
              location = visit('/app', true);
              break;
            }
            case 'Leave':
              if (!session) return yield* Effect.fail(denied());
              if (!removed) yield* api.request('leave', session);
              remember(null, session);
              location = visit('/app', true);
          }
          const active = readSession();
          return Message.SessionSaved({
            location,
            rooms: readRooms().map(roomInfo),
            session: active && roomInfo(active),
          });
        }).pipe(
          Effect.catch((e) =>
            Effect.succeed(
              dialog
                ? Message.DeviceActionFailed({ watch, error: errorMessage(e) })
                : Message.SessionFailed({ error: errorMessage(e) }),
            ),
          ),
        );
      };
    }),
  );
}
