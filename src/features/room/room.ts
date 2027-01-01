import { notice } from '../../components/ui/notice';
import type { UI, Child } from '../../ui/view';
import { Mount } from 'effect/ui';
import { Effect, Schema, Stream } from 'effect';
import type { RoomMedia } from './media';
import { Message, type Model } from '../../ui/model';
import { roomScreen } from '../../router';
import type { RoomInfo } from '../../sessions';
import { RoomHeader } from './parts/room-header';
import {
  ConnectionNotice,
  ConnectionIndicator,
  ErrorNotice,
  EventNotice,
} from './parts/room-notices';
import { DeviceSettingsModal, InvitationModal, LeaveRoomConfirmation } from './parts/room-modals';
import { NightView } from './parts/night-view';

import { recentEvent } from './lib/recent-event';
import { RECENT_SOUND_MS } from './lib/nest-state';
import styles from './room.module.css';
import { button } from '../../components/ui/button';

const NightMode = Mount.make(
  'NightMode',
  { args: { dim: Schema.Boolean } },
  (_: HTMLElement, initial, changes) =>
    Effect.scoped(
      Effect.gen(function* () {
        function sync({ dim }: typeof initial) {
          document.documentElement.dataset.dim = String(dim);
          localStorage.setItem('kueki-dim', String(dim));
        }
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            delete document.documentElement.dataset.dim;
            localStorage.setItem('kueki-dim', 'false');
          }),
        );
        sync(initial);
        yield* Stream.runForEach(changes, (next) => Effect.sync(() => sync(next)));
        return yield* Effect.never;
      }),
    ),
);

function roomData(monitor: Model['monitor'], session: RoomInfo, installRequired: boolean) {
  const { devices, connection } = monitor;
  const sensitivity = devices.find((device) => device.id === session.deviceId)?.sensitivity ?? 2;
  const isBaby = session.role === 'baby';
  const connected = connection === 'Connected';
  const babies = devices.filter((device) => device.role === 'baby');
  const mutedBabies = babies
    .filter((device) => device.mutedBy.includes(session.deviceId))
    .map((device) => device.id);
  const parents = devices.filter((device) => device.role === 'parent' && device.online);
  return {
    ...monitor,
    session,
    installRequired,
    parents,
    babies,
    mutedBabies,
    sensitivity,
    isBaby,
    connected,
  };
}
export type RoomData = ReturnType<typeof roomData>;
export function Room(
  ui: UI,
  {
    session,
    monitor,
    roomSwitcher,
    pathname,
    media,
    tipOpen,
    installRequired,
    offlineError,
  }: {
    session: RoomInfo;
    monitor: Model['monitor'];
    roomSwitcher: Child;
    pathname: string;
    media: RoomMedia;
    tipOpen: boolean;
    installRequired: boolean;
    offlineError: boolean;
  },
) {
  const { h, t } = ui;
  const room = roomData(monitor, session, installRequired);
  const {
    watch,
    isBaby,
    connected,
    babies,
    mutedBabies,
    events,
    dismissedEventsThrough,
    dim,
    error,
    connection,
    parentAwake,
    needsInteraction,
    active,
    awake,
    modal,
  } = room;
  const onMonitor = !/^\/app\/(activity|settings)/.test(pathname);
  const wakeWaiting = !isBaby && connected && !parentAwake && needsInteraction;
  // Baby devices never show event notices, so they skip the scan on every level update.
  const latestEvent = isBaby
    ? undefined
    : recentEvent(
        events.filter((event) => {
          if (mutedBabies.includes(event.deviceId)) return false;
          if (event.kind === 'noise') return true;
          const device = babies.find((candidate) => candidate.id === event.deviceId);
          if (!device) return false;
          return event.kind === 'offline' ? !device.online : device.online && !device.monitoring;
        }),
        dismissedEventsThrough,
        Date.now(),
        RECENT_SOUND_MS,
      );
  // A lost connection or an error needs the parent's full screen, so the night view steps aside.
  // It stays through the brief 'Connecting' of a reload or reconnect, which would otherwise flash
  // the room. A baby device keeps listening on its own, and lighting up the nursery helps no one.
  const nightView = dim && !error && (isBaby || connected || connection === 'Connecting');
  function roomNotice() {
    // One notice at a time, most urgent first: stacked banners pushed the room itself off a phone
    // screen. On Monitor the nest summary already tells the same story as an event would.
    if (!connected)
      return ConnectionNotice(ui, {
        connection: connection,
        onLeave:
          connection === 'Access removed'
            ? Message.RoomDialog({ modal: 'leave-removed' })
            : undefined,
      });
    if (error)
      return ErrorNotice(ui, { error: error, onDismiss: Message.RoomError({ watch, error: '' }) });
    if (!onMonitor)
      return (
        !isBaby &&
        latestEvent &&
        EventNotice(ui, {
          event: latestEvent,
          onDismiss: Message.DismissedEvent({ at: latestEvent.at }),
        })
      );
    if (wakeWaiting)
      return notice(h, 'alert', 'div')
        .attr('data-slot', 'wake-lock-notice')
        .attr('data-state', 'tap')
        .children(
          h.span.children(t('room.screenWakeTap')),
          button(h, { variant: 'secondary', size: 'small' })
            .prop('onclick', () => media.controls?.activate())
            .children(t('room.screenWakeAction')),
        );
    if (!parentAwake && !isBaby)
      return notice(h)
        .attr('data-slot', 'wake-lock-notice')
        .attr('data-state', 'unavailable')
        .children(t('room.screenWakeUnavailable'));
    return null;
  }
  return h.main
    .class(styles.room)
    .onMount(NightMode({ dim }))
    .children(
      h.div
        .key(String(watch))
        .onMount(media.mount({ watch, deviceId: session.deviceId, role: session.role }))
        .attr('hidden', ''),
      [
        /* Behind the night view the room is hidden, so it must not take focus or speak either. */ h.div
          .attr('data-slot', 'room-body')
          .attr('inert', nightView ? '' : undefined)
          .children(
            RoomHeader(ui, {
              roomName: session.roomName,
              roomSwitcher: roomSwitcher,
              pathname,
              dimmed: dim,

              indicator: ConnectionIndicator(ui, {
                tipOpen,
                connected: connected,
                connection: connection,
                parentAwake: parentAwake,
              }),
            }),
            h.div.class(styles.roomAlerts).children(roomNotice()),
            h.div
              .attr('data-slot', 'room-scroll')
              .children(
                h.div
                  .attr('data-slot', 'room-content')
                  .children(
                    h.div.class(styles.roomGrid).children(roomScreen(ui, room, pathname, media)),
                    offlineError && notice(h).children(t('pwa.offlineUnavailable')),
                  ),
              ),
          ),
        nightView && NightView(ui, { room, screenAwake: isBaby ? !active || awake : parentAwake }),
      ],
      modal === 'invite' && InvitationModal(ui, room),
      modal === 'settings' && DeviceSettingsModal(ui, room),
      modal === 'leave-removed' &&
        LeaveRoomConfirmation(ui, room, Message.RoomDialog({ modal: '' })),
    );
}
