import { DEFAULT_ROOM_SETTINGS } from '../protocol';
import { snapshot, Settings, Role } from '../wire';
import { RoomInfo } from '../sessions';
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
export const Location = Schema.Struct({
  pathname: Schema.String,
  hash: Schema.String,
  searchStr: Schema.String,
});
export const Locale = Schema.Literals(['en', 'de']);
const AudioStatus = Schema.Literals([
  'connecting',
  'live',
  'paused',
  'stopped',
  'disconnected',
  'failed',
  '',
]);
const AudioStatuses = Schema.Record(Schema.String, AudioStatus);
const RoomModal = Schema.Literals(['', 'invite', 'settings', 'leave-removed']);
export const Connection = Schema.Literals([
  'Connecting',
  'Connected',
  'Connection lost',
  'Access removed',
  'Room inactive',
  'Open in another tab',
]);
const watch = { watch: Schema.Number };
const Monitor = Schema.Struct({
  ...watch,
  ...snapshot,
  connection: Connection,
  stateFresh: Schema.Boolean,
  active: Schema.Boolean,
  level: Schema.Number,
  awake: Schema.Boolean,
  parentAwake: Schema.Boolean,
  needsInteraction: Schema.Boolean,
  audioStatuses: AudioStatuses,
  dim: Schema.Boolean,
  busy: Schema.Boolean,
  error: Schema.String,
  modal: RoomModal,
  confirming: Schema.Boolean,
  dialogError: Schema.String,
  copied: Schema.String,
  accessNotice: Schema.String,
  push: Schema.Boolean,
  pushTest: Schema.String,
  dismissedEventsThrough: Schema.Number,
});
export function idle(watch: number): typeof Monitor.Type {
  return {
    watch,
    devices: [],
    events: [],
    settings: DEFAULT_ROOM_SETTINGS,
    connection: 'Connecting',
    stateFresh: false,
    active: false,
    level: 0,
    awake: false,
    parentAwake: false,
    needsInteraction: false,
    audioStatuses: {},
    dim: false,
    busy: false,
    error: '',
    modal: '',
    confirming: false,
    dialogError: '',
    copied: '',
    accessNotice: '',
    push: false,
    pushTest: '',
    dismissedEventsThrough: 0,
  };
}
export const Model = Schema.Struct({
  monitor: Monitor,
  location: Location,
  locale: Locale,
  roomsOpen: Schema.Boolean,
  tipOpen: Schema.Boolean,
  session: Schema.NullOr(RoomInfo),
  rooms: Schema.mutable(Schema.Array(RoomInfo)),
  privacy: Schema.Boolean,
  forgetting: Schema.NullOr(RoomInfo),
  switching: Schema.Boolean,
  switchError: Schema.String,
  joining: Schema.Boolean,
  joinError: Schema.String,
  registering: Schema.Boolean,
  registrationError: Schema.String,
  installed: Schema.Boolean,
  canInstall: Schema.Boolean,
  guide: Schema.Boolean,
  updateAvailable: Schema.Boolean,
  updateDismissed: Schema.Boolean,
  nudge: Schema.Boolean,
  offlineError: Schema.Boolean,
});
export const Setting = UiSchema.TaggedEnum({
  Alerts: { settings: Settings },
  Sensitivity: { target: Schema.String, sensitivity: Schema.Number },
  Mute: { target: Schema.String, muted: Schema.Boolean },
});
export const SessionAction = UiSchema.TaggedEnum({
  Activate: { room: RoomInfo },
  Add: { to: Schema.Literals(['/app/create', '/app/join']), hash: Schema.String },
  Forget: { room: RoomInfo },
  SwitchRole: {},
  Leave: {},
});
export const RoomAction = UiSchema.TaggedEnum({
  Remove: { target: Schema.String },
  Reset: {},
  Notify: {},
  TestPush: {},
  Copy: { value: Schema.String, label: Schema.String },
});
export const Registration = Schema.Struct({
  role: Role,
  name: Schema.String,
  roomKey: Schema.String,
  roomName: Schema.String,
  join: Schema.Boolean,
});
export const Message = UiSchema.TaggedEnum({
  SubmittedRegistration: { registration: Registration },
  RegistrationFailed: { error: Schema.String },
  RequestedSession: { action: SessionAction, invitation: Schema.optionalKey(Schema.Boolean) },
  SessionFailed: { error: Schema.String },
  DeviceActionFailed: { ...watch, error: Schema.String },
  SessionSaved: {
    session: Schema.NullOr(RoomInfo),
    rooms: Schema.mutable(Schema.Array(RoomInfo)),
    location: Location,
  },
  RequestedRoomAction: { action: RoomAction },
  RoomActionFailed: { ...watch, action: RoomAction, error: Schema.String },
  RoomActionDone: { ...watch, action: RoomAction },
  ChangedSetting: { setting: Setting },
  SavedSetting: { ...watch },
  SessionsChanged: {
    session: Schema.NullOr(RoomInfo),
    rooms: Schema.mutable(Schema.Array(RoomInfo)),
  },
  OpenedPrivacy: { open: Schema.Boolean },
  ForgotRequested: { room: Schema.NullOr(RoomInfo) },
  RequestedPage: { to: Schema.String, replace: Schema.optionalKey(Schema.Boolean) },
  Registered: {
    session: RoomInfo,
    rooms: Schema.mutable(Schema.Array(RoomInfo)),
    location: Location,
  },
  Installed: { installed: Schema.Boolean },
  InstallAvailable: { available: Schema.Boolean },
  Guide: { open: Schema.Boolean },
  UpdateAvailable: {},
  RequestedInstall: {},
  RequestedUpdate: {},
  DismissedNudge: {},
  UpdateDismissed: {},
  Nudge: { show: Schema.Boolean },
  OfflineUnavailable: {},
  AudioChanged: { ...watch, statuses: AudioStatuses },
  ParentWake: { ...watch, awake: Schema.Boolean, needsInteraction: Schema.Boolean },
  RoomBusy: { ...watch, busy: Schema.Boolean },
  RoomError: { ...watch, error: Schema.String },
  RoomDialog: { modal: RoomModal },
  Confirming: { confirming: Schema.Boolean },
  PushEnabled: { ...watch, enabled: Schema.Boolean },
  DismissedEvent: { at: Schema.Number },
  Dimmed: { dim: Schema.Boolean },
  Snapshot: { ...watch, ...snapshot },
  ConnectionChanged: { ...watch, status: Connection },
  Monitoring: { ...watch, active: Schema.Boolean },
  Sampled: { ...watch, level: Schema.Number },
  WakeChanged: { ...watch, awake: Schema.Boolean },
  Navigated: { location: Location },
  SelectedLanguage: { locale: Locale },
  Rooms: { open: Schema.Boolean },
  ConnectionTip: { open: Schema.Boolean },
});
export type Message = typeof Message.Type;
export type Model = typeof Model.Type;

export function initialModel({
  dim,
  ...initial
}: Pick<Model, 'location' | 'locale' | 'session' | 'rooms' | 'installed'> & {
  dim: boolean;
}): Model {
  return {
    ...initial,
    monitor: { ...idle(0), dim },
    roomsOpen: false,
    tipOpen: false,
    privacy: false,
    forgetting: null,
    switching: false,
    switchError: '',
    joining: false,
    joinError: '',
    registering: false,
    registrationError: '',
    guide: false,
    updateAvailable: false,
    updateDismissed: false,
    offlineError: false,
    canInstall: false,
    nudge: false,
  };
}
