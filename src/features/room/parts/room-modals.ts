import { caption } from '../../../components/ui/text';
import { notice } from '../../../components/ui/notice';
import type { UI } from '../../../ui/view';
import { Message, RoomAction, SessionAction } from '../../../ui/model';
import {
  CheckIcon,
  CopyIcon,
  DeviceIcon,
  DisclosureIcon,
  ForwardIcon,
  InviteLinkIcon,
} from '../../../icons';
import type { RoomData } from '../room';
import { InvitationQr } from '../../../InvitationQr';
import { invitationLink } from '../../../invitation-link';
import { Dialog } from '../../../components/ui/dialog';
import type { PublicDevice } from '../../../protocol';
import { RenameField } from './rename-field';
import { button } from '../../../components/ui/button';
import styles from './room-modals.module.css';
import { codeLook } from '../../../components/ui/text';

const close = Message.RoomDialog({ modal: '' });
const cancel = Message.Confirming({ confirming: false });
function DialogError(ui: UI, { error }: { error: string }) {
  const { h } = ui;
  if (!error) return null;
  return notice(h).attr('role', 'alert').attr('data-slot', 'dialog-error').children(error);
}

export function InvitationModal(ui: UI, room: RoomData) {
  const { h, t } = ui;
  const {
    accessNotice,
    busy,
    connected,
    copied,
    isBaby,
    dialogError: error,
    confirming,
    session: { roomName, roomKey: invitation },
  } = room;
  if (confirming)
    return ResetInvitationConfirmation(ui, {
      busy,
      onCancel: cancel,
      onConfirm: Message.RequestedRoomAction({ action: RoomAction.Reset() }),
    });
  return Dialog(ui, {
    title: t('roomInvite.title'),
    slot: 'invite-dialog',
    close,
    children: [
      h.p.children(t('roomInvite.body')),
      InvitationQr(ui, { code: invitation, roomName: roomName }),
      h.label.children(
        t('roomInvite.codeLabel'),
        h.input
          .attrs(codeLook)
          .attr('data-slot', 'invite-code')
          .attr('readOnly', '')
          .prop('value', invitation)
          .prop('onfocus', (event: FocusEvent & { target: HTMLInputElement }) =>
            event.target.select(),
          ),
      ),
      caption(h).children(t('roomInvite.shareHint')),
      h.div.class(styles.inviteActions).children(
        button(h, { variant: 'primary', full: true })
          .attr('data-slot', 'copy-invite-link')
          .on(
            'click',
            Message.RequestedRoomAction({
              action: RoomAction.Copy({
                value: invitationLink(invitation, roomName),
                label: 'link',
              }),
            }),
          )
          .children(
            copied === 'link'
              ? CheckIcon(h, { size: 18, weight: 'bold' })
              : InviteLinkIcon(h, { size: 18 }),
            ' ',
            copied === 'link' ? t('roomInvite.linkCopied') : t('roomInvite.copyLink'),
          ),
        button(h, { variant: 'secondary', full: true })
          .attr('data-slot', 'copy-invite-code')
          .on(
            'click',
            Message.RequestedRoomAction({
              action: RoomAction.Copy({ value: invitation, label: 'code' }),
            }),
          )
          .children(
            CopyIcon(h, { size: 17 }),
            copied === 'code' ? t('roomInvite.codeCopied') : t('roomInvite.copyCode'),
          ),
      ),
      DialogError(ui, { error: error }),
      !isBaby &&
        button(h, { variant: 'quiet', tone: 'danger', disabled: busy || !connected })
          .class(styles.resetInvitation)
          .attr('data-slot', 'reset-invitation')
          .on('click', Message.Confirming({ confirming: true }))
          .children(t('roomInvite.reset')),
      accessNotice && caption(h).attr('role', 'status').children(accessNotice),
    ],
  });
}

function ResetInvitationConfirmation(
  ui: UI,
  {
    busy,
    onCancel,
    onConfirm,
  }: {
    busy: boolean;
    onCancel: Message;
    onConfirm: Message;
  },
) {
  const { h } = ui;
  const t = ui.t;
  return Dialog(ui, {
    title: t('resetInvitation.title'),
    slot: 'reset-invitation-dialog',
    close: onCancel,
    children: [
      h.p.children(t('resetInvitation.body')),
      button(h, { variant: 'primary', full: true, tone: 'danger', disabled: busy })
        .attr('data-slot', 'confirm-reset-invitation')
        .on('click', onConfirm)
        .children(t('resetInvitation.confirm')),
      button(h, { variant: 'secondary', full: true })
        .attr('data-slot', 'keep-invitation')
        .on('click', onCancel)
        .children(t('resetInvitation.keep')),
    ],
  });
}

export function DeviceSettingsModal(ui: UI, room: RoomData) {
  const { h, t } = ui;
  const { busy, session, dialogError: error, isBaby, confirming } = room;
  if (confirming) return LeaveRoomConfirmation(ui, room, cancel);
  return Dialog(ui, {
    title: t('deviceSettings.title'),
    slot: 'device-settings-dialog',
    close,
    children: [
      h.div
        .class(styles.settingDetail)
        .children(
          DeviceIcon(h, { size: 24 }),
          h.div.children(
            h.strong.children(session.name),
            h.p.children(isBaby ? t('settings.deviceTypeBaby') : t('settings.deviceTypeParent')),
          ),
        ),
      RenameField(h, {
        key: `device:${session.deviceId}:${session.name}`,
        props: {
          locale: ui.locale,
          session,
          label: t('deviceSettings.name'),
          slot: 'rename-own-device',
          value: session.name,
        },
        onEmit: { Finished: () => undefined },
      }),
      button(h, { variant: 'secondary', full: true, disabled: busy })
        .attr('data-slot', 'switch-role')
        .on('click', Message.RequestedSession({ action: SessionAction.SwitchRole() }))
        .children(
          isBaby ? t('deviceSettings.switchToParent') : t('deviceSettings.switchToBaby'),
          DisclosureIcon(h, { size: 17 }),
        ),
      DialogError(ui, { error: error }),
      caption(h).children(t('deviceSettings.switchHint')),
      h.hr,
      button(h, { variant: 'quiet', tone: 'danger', disabled: busy })
        .attr('data-slot', 'leave-room')
        .on('click', Message.Confirming({ confirming: true }))
        .children(t('deviceSettings.leave'), ' ', ForwardIcon(h, { size: 16 })),
      caption(h).children(t('deviceSettings.leaveHint')),
    ],
  });
}

export function LeaveRoomConfirmation(
  ui: UI,
  { busy, dialogError: error }: RoomData,
  onCancel: Message,
) {
  const { h, t } = ui;
  return Dialog(ui, {
    title: t('leaveRoom.title'),
    slot: 'leave-room-dialog',
    close: onCancel,
    children: [
      h.p.children(t('leaveRoom.body')),
      button(h, { variant: 'primary', full: true, tone: 'danger', disabled: busy })
        .attr('data-slot', 'confirm-leave-room')
        .on('click', Message.RequestedSession({ action: SessionAction.Leave() }))
        .children(t('leaveRoom.confirm')),
      button(h, { variant: 'secondary', full: true })
        .attr('data-slot', 'stay-in-room')
        .on('click', onCancel)
        .children(t('leaveRoom.stay')),
      DialogError(ui, { error: error }),
    ],
  });
}

export function RemoveDeviceConfirmation<M>(
  ui: UI<M>,
  {
    device,
    busy,
    onCancel,
    onConfirm,
  }: {
    device: PublicDevice;
    busy: boolean;
    onCancel: M;
    onConfirm: M;
  },
) {
  const { h } = ui;
  const t = ui.t;
  return Dialog(ui, {
    title: t('removeDevice.title', { name: device.name }),
    slot: 'remove-device-dialog',
    close: onCancel,
    children: [
      h.p.children(t('removeDevice.body', { name: device.name })),
      button(h, { variant: 'primary', full: true, tone: 'danger', disabled: busy })
        .attr('data-slot', 'confirm-remove-device')
        .on('click', () => onConfirm)
        .children(t('removeDevice.confirm', { name: device.name })),
      button(h, { variant: 'secondary', full: true })
        .attr('data-slot', 'keep-device')
        .on('click', () => onCancel)
        .children(t('removeDevice.keep')),
    ],
  });
}
