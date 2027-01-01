import { Command } from 'effect/ui';
import { Effect, Schema } from 'effect';
import { RoomInfo } from '../../sessions';
import { MonitorApi } from '../../connection';
import { Message, RoomAction } from '../../ui/model';
import { subscribeToPush } from '../../pwa';
import { translate } from '../../intl/standalone';
import { errorMessage } from '../../format';

export class RunRoomAction extends Command.Service<RunRoomAction>()('kueki/RunRoomAction', {
  args: { session: RoomInfo, watch: Schema.Number, action: RoomAction },
  success: Message,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* MonitorApi;
      return ({ session, watch, action }) =>
        Effect.gen(function* () {
          switch (action._tag) {
            case 'Remove':
              yield* api.request('remove-device', { ...session, target: action.target });
              break;
            case 'Reset':
              yield* api.request('reset-invitation', session);
              break;
            case 'Notify': {
              const subscription = yield* Effect.tryPromise({
                try: subscribeToPush,
                catch: errorMessage,
              });
              yield* api.request('subscription', { ...session, subscription });
              break;
            }
            case 'TestPush':
              yield* api.request('test-push', session);
              break;
            case 'Copy':
              yield* Effect.tryPromise({
                try: () => navigator.clipboard.writeText(action.value),
                catch: () => translate()('room.copyUnavailable'),
              });
              break;
          }
        }).pipe(
          Effect.match({
            onSuccess: () => Message.RoomActionDone({ watch, action }),
            onFailure: (e) =>
              Message.RoomActionFailed({
                watch,
                action,
                error: typeof e === 'string' ? e : e.message,
              }),
          }),
        );
    }),
  );
}
