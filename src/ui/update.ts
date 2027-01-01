import { idle, type Model, type Message } from './model';
import { APP_ROUTES } from '../../worker/routes';
import { translate } from '../intl/standalone';

export function updateBlocked(monitor: Model['monitor']) {
  return (
    monitor.active ||
    Object.values(monitor.audioStatuses).some(
      (status) => status === 'connecting' || status === 'live' || status === 'paused',
    )
  );
}

export function update(model: Model, event: Message): Partial<Model> {
  // Ignore callbacks from an earlier visit, even after returning to the same device.
  if ('watch' in event && event.watch !== model.monitor.watch) return {};
  const patch = reduce(model, event);
  // Dismissing the warning during playback still leaves the update available afterwards.
  if (
    model.updateDismissed &&
    patch.monitor &&
    updateBlocked(model.monitor) !== updateBlocked(patch.monitor)
  )
    return { ...patch, updateDismissed: false };
  return patch;
}

function reduce(model: Model, event: Message): Partial<Model> {
  const { monitor } = model;
  switch (event._tag) {
    case 'ChangedSetting':
    case 'SavedSetting':
      // The socket delivers the authoritative settings to every device.
      return {};
    case 'SessionSaved':
    case 'SessionsChanged': {
      const { session, rooms } = event;
      const changed =
        session?.deviceId !== model.session?.deviceId ||
        session?.role !== model.session?.role ||
        session?.roomId !== model.session?.roomId;
      return {
        session,
        rooms,
        ...(event._tag === 'SessionSaved'
          ? {
              location: event.location,
              switching: false,
              joining: false,
              forgetting: null,
              roomsOpen: false,
              joinError: '',
              switchError: '',
            }
          : {}),
        ...(changed
          ? {
              monitor: idle(monitor.watch + 1),
              nudge: false,
              tipOpen: false,
            }
          : {}),
      };
    }
    case 'OpenedPrivacy':
      return { privacy: event.open };
    case 'ForgotRequested':
      return { forgetting: event.room };
    case 'RequestedSession':
      return event.action._tag === 'SwitchRole' || event.action._tag === 'Leave'
        ? { monitor: { ...monitor, busy: true, dialogError: '' } }
        : { switching: true, joining: !!event.invitation, joinError: '', switchError: '' };
    case 'DeviceActionFailed':
      return { monitor: { ...monitor, busy: false, dialogError: event.error } };
    case 'SessionFailed':
      return {
        switching: false,
        joining: false,
        ...(model.joining ? { joinError: event.error } : { switchError: event.error }),
      };
    case 'RequestedInstall':
    case 'RequestedUpdate':
    case 'RequestedPage':
      return {};
    case 'DismissedNudge':
      return { nudge: false };
    case 'SubmittedRegistration':
      return { registering: true, registrationError: '' };
    case 'RegistrationFailed':
      return { registering: false, registrationError: event.error };
    case 'Registered':
      return {
        registering: false,
        registrationError: '',
        roomsOpen: false,
        tipOpen: false,
        session: event.session,
        rooms: event.rooms,
        location: event.location,
        monitor: idle(monitor.watch + 1),
        nudge: false,
      };
    case 'Installed':
      return {
        installed: event.installed,
        ...(event.installed ? { guide: false, nudge: false, canInstall: false } : {}),
      };
    case 'InstallAvailable':
      return { canInstall: event.available };
    case 'Guide':
      return { guide: event.open, nudge: false };
    case 'UpdateAvailable':
      return { updateAvailable: true, updateDismissed: false };
    case 'UpdateDismissed':
      return { updateDismissed: true };
    case 'Nudge':
      return { nudge: event.show };
    case 'OfflineUnavailable':
      return { offlineError: true };
    case 'AudioChanged':
      return { monitor: { ...monitor, audioStatuses: event.statuses } };
    case 'ParentWake':
      return {
        monitor: { ...monitor, parentAwake: event.awake, needsInteraction: event.needsInteraction },
      };
    case 'RoomBusy':
      return { monitor: { ...monitor, busy: event.busy } };
    case 'RoomError':
      return { monitor: { ...monitor, error: event.error } };
    case 'RoomDialog':
      return { monitor: { ...monitor, modal: event.modal, confirming: false, dialogError: '' } };
    case 'Confirming':
      return { monitor: { ...monitor, confirming: event.confirming, dialogError: '' } };
    case 'RequestedRoomAction':
      return {
        monitor: {
          ...monitor,
          busy: event.action._tag !== 'Copy',
          error: '',
          dialogError: '',
          confirming: false,
          pushTest: event.action._tag === 'TestPush' ? '' : monitor.pushTest,
        },
      };
    case 'RoomActionFailed': {
      const dialog = event.action._tag === 'Reset' || event.action._tag === 'Copy';
      return {
        monitor: {
          ...monitor,
          busy: false,
          ...(dialog ? { dialogError: event.error } : { error: event.error }),
          ...(event.action._tag === 'TestPush' ? { push: false } : {}),
        },
      };
    }
    case 'RoomActionDone': {
      const next = { ...monitor, busy: false };
      const t = translate(model.locale);
      switch (event.action._tag) {
        case 'Copy':
          return { monitor: { ...next, copied: event.action.label } };
        case 'Remove':
        case 'Reset':
          return {
            monitor: {
              ...next,
              copied: '',
              accessNotice: t(
                event.action._tag === 'Remove' ? 'room.deviceRemoved' : 'room.invitationReset',
              ),
            },
          };
        case 'Notify':
          return { monitor: { ...next, push: true } };
        case 'TestPush':
          return { monitor: { ...next, pushTest: t('settings.notificationsAccepted') } };
      }
    }
    case 'PushEnabled':
      return { monitor: { ...monitor, push: event.enabled } };
    case 'DismissedEvent':
      return { monitor: { ...monitor, dismissedEventsThrough: event.at } };
    case 'Dimmed':
      return { monitor: { ...monitor, dim: event.dim } };
    case 'Snapshot':
      return {
        monitor: {
          ...monitor,
          devices: event.devices,
          events: event.events,
          settings: event.settings,
          stateFresh: true,
        },
      };
    case 'ConnectionChanged':
      return {
        monitor: {
          ...monitor,
          connection: event.status,
          stateFresh: event.status === 'Connected' && monitor.stateFresh,
        },
      };
    case 'Monitoring':
      return { monitor: { ...monitor, active: event.active } };
    case 'Sampled':
      return { monitor: { ...monitor, level: event.level } };
    case 'WakeChanged':
      return { monitor: { ...monitor, awake: event.awake } };
    case 'Navigated': {
      const { location } = event;
      return {
        location,
        registrationError: '',
        ...(model.session && !APP_ROUTES.has(location.pathname)
          ? { monitor: idle(monitor.watch + 1) }
          : {}),
        nudge: false,
        roomsOpen: false,
        tipOpen: false,
        joinError: '',
      };
    }
    case 'SelectedLanguage':
      return { locale: event.locale };
    case 'Rooms':
      return { roomsOpen: event.open, switchError: '' };
    case 'ConnectionTip':
      return { tipOpen: event.open };
  }
}
