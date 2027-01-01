import { Command, UiSchema } from 'effect/ui';
import { Effect, Schema } from 'effect';
import { parseInvitation } from './invitation-link';
import { translate } from './intl/standalone';
import { Role } from './wire';
import { Locale, Location, Message, Registration } from './ui/model';
import { MonitorApi } from './connection';
import { remember } from './session-actions';
import { readRooms, roomInfo } from './sessions';
import { route } from './navigation';
import { errorMessage } from './format';
const Scanner = Schema.Literals(['', 'camera', 'invalid']);
export const Setup = Schema.Struct({
  name: Schema.String,
  roomKey: Schema.String,
  roomName: Schema.String,
  chosenRole: Schema.NullOr(Role),
  scanning: Schema.Boolean,
  failure: Scanner,
  editingInvitation: Schema.NullOr(Schema.Boolean),
});
export function setup(
  location: typeof Location.Type,
  locale: typeof Locale.Type,
): typeof Setup.Type {
  return {
    name: '',
    roomKey: parseInvitation(location.hash).code,
    roomName: translate(locale)('welcome.defaultRoomName'),
    chosenRole: null,
    scanning: false,
    failure: '',
    editingInvitation: null,
  };
}

export const SetupMessage = UiSchema.TaggedEnum({
  EnteredName: { name: Schema.String },
  EnteredRoomName: { name: Schema.String },
  EnteredInvitation: { code: Schema.String },
  ChoseRole: { role: Role },
  EditingInvitation: { editing: Schema.Boolean },
  Scanning: { open: Schema.Boolean },
  ScanFailed: { failure: Scanner },
  Scanned: { code: Schema.String },
  SubmittedSetup: { role: Schema.NullOr(Role), join: Schema.Boolean },
  RequestedPage: { to: Schema.Literals(['/app', '/app/create', '/app/join']) },
});
export const SetupEvent = UiSchema.TaggedEnum({
  SubmittedRegistration: { registration: Registration },
  RequestedPage: { to: Schema.String },
});
export class Register extends Command.Service<Register>()('kueki/Register', {
  args: Registration.fields,
  success: Message,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* MonitorApi;
      return ({ role, name, roomKey, roomName, join }) =>
        api.request('register', { role, name, ...(join ? { roomKey } : { roomName }) }).pipe(
          Effect.flatMap((session) =>
            Effect.try(() => {
              remember(session, null);
              history.replaceState(null, '', '/app');
              return Message.Registered({
                session: roomInfo(session),
                rooms: readRooms().map(roomInfo),
                location: route(),
              });
            }),
          ),
          Effect.match({
            onFailure: (e) => Message.RegistrationFailed({ error: errorMessage(e) }),
            onSuccess: (message) => message,
          }),
        );
    }),
  );
}
