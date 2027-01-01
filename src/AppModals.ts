import { notice } from './components/ui/notice';
import type { UI } from './ui/view';
import { Popover } from 'effect/ui/kit';

import { Message, SessionAction } from './ui/model';
import { CheckIcon, ExpandIcon } from './icons';
import type { RoomInfo } from './sessions';
import { Dialog } from './components/ui/dialog';
import { button } from './components/ui/button';
import styles from './AppModals.module.css';

export function InvitationModal(
  ui: UI,
  {
    currentRoom,
    error,
    joining,
    onConfirm,
    onDismiss,
  }: {
    currentRoom: string;
    error: string;
    joining: boolean;
    onConfirm: Message;
    onDismiss: Message;
  },
) {
  const { h } = ui;
  const t = ui.t;
  return Dialog(ui, {
    title: t('invite.openTitle'),
    slot: 'invitation-modal',
    close: joining ? undefined : onDismiss,
    children: [
      h.p.children(t('invite.switchBody', { room: currentRoom })),
      button(h, { variant: 'primary', full: true, disabled: joining })
        .attr('data-slot', 'invitation-confirm')
        .attr('data-busy', String(joining))
        .on('click', onConfirm)
        .children(joining ? t('invite.switching') : t('invite.switchAndJoin')),
      button(h, { variant: 'secondary', full: true, disabled: joining })
        .attr('data-slot', 'invitation-keep')
        .on('click', onDismiss)
        .children(t('invite.keep')),
      error && notice(h).attr('role', 'alert').children(error),
    ],
  });
}

export function RoomsPopover(
  ui: UI,
  {
    activeDeviceId,
    align,
    error,
    rooms,
    switching,
    open,
  }: {
    activeDeviceId?: string | undefined;
    align: 'start' | 'end';
    error: string;
    rooms: RoomInfo[];
    switching: boolean;
    open: boolean;
  },
) {
  const { h } = ui;
  const t = ui.t;
  const titleId = 'rooms-title';
  const trigger = [
    h.span.children(
      rooms.find((room) => room.deviceId === activeDeviceId)?.roomName || t('rooms.saved'),
    ),
    ExpandIcon(h, { size: 18 }),
  ];
  const contents = [
    h.h2.attr('id', titleId).children(t('rooms.title')),
    h.p.children(t('rooms.subtitle')),
    h.div.class(styles.savedRooms).children(
      rooms.map((room) =>
        h.div
          .class(styles.savedRoom)
          .key(String(room.roomId))
          .children(
            button(h, { variant: 'secondary', full: true, disabled: switching })
              .attr('data-slot', 'room-option')
              .attr('data-room-id', room.roomId)
              .attr('data-room-name', room.roomName)
              .attr('data-device-id', room.deviceId)
              .attr('data-device-name', room.name)
              .attr('data-active', String(room.deviceId === activeDeviceId))
              .on('click', Message.RequestedSession({ action: SessionAction.Activate({ room }) }))
              .children(
                h.span.children(
                  room.roomName,
                  h.small.children(
                    room.name,
                    ' · ',
                    room.role === 'baby' ? t('role.baby') : t('role.parent'),
                  ),
                ),
                room.deviceId === activeDeviceId && CheckIcon(h, { size: 18, weight: 'bold' }),
              ),
            room.deviceId !== activeDeviceId &&
              button(h, { variant: 'quiet', size: 'small', disabled: switching })
                .attr('data-slot', 'forget-room')
                .attr('data-room-name', room.roomName)
                .attr('aria-label', t('rooms.forgetLabel', { room: room.roomName }))
                .on('click', Message.ForgotRequested({ room }))
                .children(t('rooms.forget')),
          ),
      ),
    ),
    h.div.class(styles.roomsPopoverActions).children(
      button(h, { variant: 'primary', disabled: switching })
        .attr('data-slot', 'create-room-popover')
        .on(
          'click',
          Message.RequestedSession({ action: SessionAction.Add({ to: '/app/create', hash: '' }) }),
        )
        .children(t('welcome.createRoom')),
      button(h, { variant: 'secondary', disabled: switching })
        .attr('data-slot', 'join-room-popover')
        .on(
          'click',
          Message.RequestedSession({ action: SessionAction.Add({ to: '/app/join', hash: '' }) }),
        )
        .children(t('welcome.joinRoom')),
    ),
    error && notice(h).attr('role', 'alert').attr('data-slot', 'rooms-error').children(error),
  ];
  return Popover(h, {
    props: { open, align, sideOffset: 8, collisionPadding: 16 },
    onEmit: {
      RequestedOpen: () => (switching ? undefined : Message.Rooms({ open: true })),
      RequestedClose: () => (switching ? undefined : Message.Rooms({ open: false })),
      Settled: () => undefined,
    },
    view: (panel) =>
      h.div.attr('style', 'display:contents').children(
        panel
          .trigger({
            element: h.button
              .class(styles.roomSwitcher)
              .attr('data-slot', 'room-switcher')
              .attr('aria-label', t('rooms.switchLabel')),
          })
          .children(trigger),
        panel
          .portal(h.div)
          ?.children(
            panel
              .positioner(h.div)
              .children(
                panel
                  .popup(h.div.attr('data-slot', 'rooms-popover').attr('aria-labelledby', titleId))
                  .children(contents),
              ),
          ),
      ),
  });
}

export function ForgetRoomConfirmation(
  ui: UI,
  {
    room,
    onCancel,
    onConfirm,
  }: {
    room: RoomInfo;
    onCancel: Message;
    onConfirm: Message;
  },
) {
  const { h } = ui;
  const t = ui.t;
  return Dialog(ui, {
    title: t('forgetRoom.title', { room: room.roomName }),
    slot: 'forget-room-dialog',
    close: onCancel,
    children: [
      h.p.children(t('forgetRoom.body', { room: room.roomName })),
      button(h, { variant: 'primary', full: true, tone: 'danger' })
        .attr('data-slot', 'confirm-forget-room')
        .on('click', onConfirm)
        .children(t('forgetRoom.confirm', { room: room.roomName })),
      button(h, { variant: 'secondary', full: true })
        .attr('data-slot', 'keep-room')
        .on('click', onCancel)
        .children(t('forgetRoom.keep')),
    ],
  });
}

export function PrivacyModal(ui: UI, { onClose }: { onClose: Message }) {
  const t = ui.t;
  return Dialog(ui, {
    title: t('privacy.title'),
    slot: 'privacy-modal',
    close: onClose,
    children: PrivacyContent(ui),
  });
}

function PrivacyContent(ui: UI) {
  const { h } = ui;
  const t = ui.t;
  return [
    h.p.children(t('privacy.paragraph1')),
    h.p.children(t('privacy.paragraph2')),
    h.div
      .class(styles.projectLinks)
      .children(
        h.a
          .attr('href', 'https://github.com/carlassmann/kueki')
          .attr('target', '_blank')
          .attr('rel', 'noreferrer')
          .attr('data-slot', 'source-code')
          .children(t('privacy.source')),
        h.a
          .attr('href', 'https://carlassmann.com')
          .attr('target', '_blank')
          .attr('rel', 'noreferrer')
          .children('carlassmann.com'),
      ),
  ];
}
