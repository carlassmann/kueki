import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { MonitorApi } from '../../connection';
import { RoomInfo } from '../../sessions';
import { Message, Setting } from '../../ui/model';

export class SaveSetting extends Command.Service<SaveSetting>()('kueki/SaveSetting', {
  args: { session: RoomInfo, watch: Schema.Number, setting: Setting },
  success: Message,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* MonitorApi;
      return ({ session, watch, setting }) => {
        const save = () => {
          switch (setting._tag) {
            case 'Alerts':
              return api.request('room-settings', { ...session, settings: setting.settings });
            case 'Sensitivity':
              return api.request('sensitivity', {
                ...session,
                target: setting.target,
                sensitivity: setting.sensitivity,
              });
            case 'Mute':
              return api.request('mute', {
                ...session,
                target: setting.target,
                muted: setting.muted,
              });
          }
        };
        return save().pipe(
          Effect.match({
            onFailure: ({ message }) => Message.RoomError({ watch, error: message }),
            onSuccess: () => Message.SavedSetting({ watch }),
          }),
        );
      };
    }),
  );
}
