import type { UI, Child } from '../../../ui/view';
import type { H } from '../../../ui/view';
import { Message, Setting, RoomAction } from '../../../ui/model';
import {
  AlertIcon,
  BabyIcon,
  CheckIcon,
  DeviceIcon,
  DisclosureIcon,
  ParentIcon,
  PrivacyIcon,
  type IconComponent,
} from '../../../icons';
import { Html } from 'effect/ui/html';
import { UiSchema } from 'effect/ui';
import { Schema } from 'effect';
import { Locale } from '../../../ui/model';
import { Device } from '../../../wire';
import { RoomInfo } from '../../../sessions';
import { translate } from '../../../intl/standalone';
import { ROOM_SETTING_CHOICES } from '../../../protocol';
import { RenameField } from '../parts/rename-field';
import { RemoveDeviceConfirmation } from '../parts/room-modals';
import type { RoomData } from '../room';
import { durationText } from '../../../format';
import { LanguageSelect } from '../../../LanguageSelect';
import { button } from '../../../components/ui/button';
import { select } from '../../../components/ui/select';
import { InstallRequiredCard } from '../../../InstallGuide';
import styles from './settings-screen.module.css';

function settingsRow<M>(h: H<M>, variant?: 'field' | 'choice' | 'note' | 'device' | 'stack') {
  return h.li.class(styles.settingsRow).attr('data-variant', variant);
}
export function SettingsScreen(ui: UI, room: RoomData) {
  const { h } = ui;
  const t = ui.t;

  return h.div.class(styles.settings).children(
    !room.isBaby &&
      SettingsGroup(ui, {
        title: t('settings.room'),
        children: settingsRow(h, 'field').children(
          RenameField(h, {
            key: `room:${room.watch}:${room.session.roomName}`,
            props: {
              locale: ui.locale,
              session: room.session,
              label: t('settings.roomName'),
              slot: 'rename-room',
              value: room.session.roomName,
            },
            onEmit: { Finished: () => undefined },
          }),
        ),
      }),
    AlertSettings(ui, { room: room }),
    RoomDevices(ui, { room: room }),
    room.isBaby ? BabySetup(ui) : NotificationSetup(ui, { room: room }),
    SettingsGroup(ui, {
      title: t('language.title'),
      children: settingsRow(h).children(
        h.span.class(styles.settingsRowLabel).children(t('language.label')),
        LanguageSelect(ui, { showLabel: false }),
      ),
    }),
    SettingsGroup(ui, {
      title: t('settings.thisDevice'),
      children: [
        SettingsLinkRow(ui, {
          icon: DeviceIcon,
          label: t('settings.manageDevice'),
          slot: 'manage-device',
          onClick: Message.RoomDialog({ modal: 'settings' }),
        }),
        SettingsLinkRow(ui, {
          icon: PrivacyIcon,
          label: t('common.privacy'),
          slot: 'open-privacy',
          onClick: Message.OpenedPrivacy({ open: true }),
        }),
      ],
    }),
  );
}

const ALERT_SETTINGS = [
  ['alertAfterMs', 'alerts.alertAfter', 'alerts.alertAfterHint'],
  ['cooldownMs', 'alerts.cooldown', 'alerts.cooldownHint'],
  ['offlineAlertMs', 'alerts.offlineAlert', 'alerts.offlineAlertHint'],
  ['retentionMs', 'alerts.retention', 'alerts.retentionHint'],
] as const;

function AlertSettings(ui: UI, { room }: { room: RoomData }) {
  const { h } = ui;
  const t = ui.t;

  if (room.isBaby) return null;

  return SettingsGroup(ui, {
    title: t('alerts.title'),
    children: ALERT_SETTINGS.map(([key, label, hint]) =>
      settingsRow(h, 'choice')
        .key(String(key))
        .children(
          h.div
            .class(styles.settingsRowText)
            .children(h.strong.children(t(label)), h.span.children(t(hint))),
          select(
            h,
            h.select
              .attr('data-slot', `alert-${key}`)
              .attr('aria-label', t(label))
              .prop('value', room.settings[key])
              .attr('disabled', room.busy || !room.connected ? '' : undefined)
              .on('change', ({ value }) =>
                Message.ChangedSetting({
                  setting: Setting.Alerts({ settings: { ...room.settings, [key]: Number(value) } }),
                }),
              )
              .children(
                ROOM_SETTING_CHOICES[key].map((choice) =>
                  h.option
                    .prop('value', choice)
                    .key(String(choice))
                    .children(durationText(choice, t)),
                ),
              ),
            'control',
          ),
        ),
    ),
  });
}

function SettingsGroup(
  ui: UI,
  {
    title,
    footer,
    children,
  }: {
    title: string;
    footer?: Child;
    children: Child;
  },
) {
  const { h } = ui;
  return h.section.children(
    h.h3.class(styles.settingsGroupTitle).children(title),
    h.ul.class(styles.settingsList).children(children),
    footer && h.p.class(styles.settingsGroupFooter).children(footer),
  );
}

export function SettingsLinkRow(
  ui: UI,
  {
    icon: Icon,
    label,
    slot,
    onClick,
  }: {
    icon: IconComponent;
    label: string;
    slot: string;
    onClick: Message;
  },
) {
  const { h } = ui;
  return h.li.children(
    h.button
      .attr('type', 'button')
      .class(styles.settingsLink)
      .attr('data-slot', slot)
      .on('click', onClick)
      .children(
        h.span.class(styles.cardIcon).children(Icon(h, { size: 19 })),
        h.span.children(label),
        DisclosureIcon(h, { size: 18 }),
      ),
  );
}

function RoomDevices(ui: UI, { room }: { room: RoomData }) {
  const { h } = ui;
  const t = ui.t;

  const otherDevices = room.devices.filter((device) => device.id !== room.session.deviceId);

  if (otherDevices.length === 0 && !room.accessNotice) return null;

  // Without a device left the notice is the card's only content, so it becomes the row itself
  // rather than a footer under an empty list that would collapse to a hairline.
  if (otherDevices.length === 0)
    return SettingsGroup(ui, {
      title: t('settings.devicesTitle'),
      children: settingsRow(h, 'note').attr('role', 'status').children(room.accessNotice),
    });

  return SettingsGroup(ui, {
    title: t('settings.devicesTitle'),
    footer: room.accessNotice
      ? h.span.attr('role', 'status').children(room.accessNotice)
      : t('settings.devicesHint'),
    children: otherDevices.map((device) =>
      DeviceRow(h, {
        key: device.id,
        props: {
          device,
          session: room.session,
          locale: ui.locale,
          busy: room.busy,
          connected: room.connected,
        },
        onEmit: {
          Removed: () =>
            Message.RequestedRoomAction({ action: RoomAction.Remove({ target: device.id }) }),
        },
      }),
    ),
  });
}
const RowMessage = UiSchema.TaggedEnum({
  Renaming: {},
  Removing: {},
  Cancelled: {},
  Confirmed: {},
});
const RowEvent = UiSchema.TaggedEnum({ Removed: {} });
const DeviceRow = Html.component({
  name: 'DeviceRow',
  props: Schema.Struct({
    device: Device,
    session: RoomInfo,
    locale: Locale,
    busy: Schema.Boolean,
    connected: Schema.Boolean,
  }),
  model: Schema.Struct({ mode: Schema.Literals(['idle', 'rename', 'remove']) }),
  message: RowMessage,
  events: RowEvent,
}).make({
  init: () => ({ mode: 'idle' }),
  update: {
    Renaming: ($) => $.evolve({ mode: 'rename' }),
    Removing: ($) => $.evolve({ mode: 'remove' }),
    Cancelled: ($) => $.evolve({ mode: 'idle' }),
    Confirmed: ($) => $.evolve({ mode: 'idle' }).emit(RowEvent.Removed()),
  },
  view: (h, { mode }) => {
    const { device, session, locale, busy, connected } = h.props;
    const t = translate(locale);
    if (mode === 'rename')
      return settingsRow(h, 'field').children(
        RenameField(h, {
          props: {
            session,
            locale,
            id: device.id,
            label: t('settings.deviceNameFor', { name: device.name }),
            value: device.name,
            slot: 'rename-device',
          },
          onEmit: { Finished: () => RowMessage.Cancelled() },
        }),
      );
    return settingsRow(h, 'device')
      .attr('data-slot', 'device-row')
      .attr('data-device-id', device.id)
      .attr('data-device-name', device.name)
      .children(
        h.span
          .class(styles.cardIcon)
          .children(
            device.role === 'baby' ? BabyIcon(h, { size: 19 }) : ParentIcon(h, { size: 19 }),
          ),
        h.div
          .class(styles.settingsRowText)
          .children(
            h.strong.children(device.name),
            h.span.children(
              device.role === 'baby' ? t('role.baby') : t('role.parent'),
              ' ·',
              ' ',
              device.online ? t('settings.deviceOnline') : t('settings.deviceOffline'),
            ),
          ),
        h.div.class(styles.deviceRowActions).children(
          button(h, { variant: 'quiet', size: 'small', disabled: !connected })
            .attr('data-slot', 'device-rename')
            .on('click', RowMessage.Renaming())
            .attr('aria-label', t('settings.renameLabel', { name: device.name }))
            .children(t('settings.rename')),
          button(h, {
            variant: 'quiet',
            size: 'small',
            tone: 'danger',
            disabled: busy || !connected,
          })
            .attr('data-slot', 'device-remove')
            .on('click', RowMessage.Removing())
            .attr('aria-label', t('settings.removeLabel', { name: device.name }))
            .children(t('settings.remove')),
        ),
        mode === 'remove' &&
          RemoveDeviceConfirmation(
            { h, t, locale },
            { device, busy, onCancel: RowMessage.Cancelled(), onConfirm: RowMessage.Confirmed() },
          ),
      );
  },
});
function BabySetup(ui: UI) {
  const { h } = ui;
  const t = ui.t;
  return SettingsGroup(ui, {
    title: t('settings.deviceSetup'),
    footer: t('settings.babyKeepPlugged'),
    children: settingsRow(h).children(
      h.ul
        .class(styles.checkList)
        .children(
          h.li.children(
            CheckIcon(h, { size: 17, weight: 'bold' }),
            ' ',
            t('settings.babyCheckAnalyzed'),
          ),
          h.li.children(
            CheckIcon(h, { size: 17, weight: 'bold' }),
            ' ',
            t('settings.babyCheckNoSave'),
          ),
          h.li.children(
            CheckIcon(h, { size: 17, weight: 'bold' }),
            ' ',
            t('settings.babyCheckListen'),
          ),
        ),
    ),
  });
}

function NotificationSetup(ui: UI, { room }: { room: RoomData }) {
  const { h } = ui;
  const t = ui.t;
  return SettingsGroup(ui, {
    title: t('settings.notifications'),
    footer: room.pushTest
      ? h.span.attr('role', 'status').children(room.pushTest)
      : t('settings.notificationsHint'),
    children: [
      room.installRequired && !room.push
        ? settingsRow(h, 'stack').children(
            InstallRequiredCard(ui, {
              children: t('pwa.notificationsNeedInstall'),
            }),
          )
        : room.push
          ? settingsRow(h).children(
              h.span.class(styles.cardIcon).children(AlertIcon(h, { size: 19 })),
              h.div
                .class(styles.settingsRowText)
                .children(
                  h.strong.children(t('settings.notificationsEnabled')),
                  h.span.children(t('settings.notificationsBody')),
                ),
              CheckIcon(h, { size: 20, weight: 'bold', className: styles.settingsRowCheck }),
            )
          : settingsRow(h, 'stack').children(
              h.p.children(t('settings.notificationsBody')),
              button(h, {
                variant: 'primary',
                size: 'small',
                full: true,
                disabled: room.busy || !room.connected,
              })
                .attr('data-slot', 'enable-notifications')
                .on('click', Message.RequestedRoomAction({ action: RoomAction.Notify() }))
                .children(AlertIcon(h, { size: 17 }), ' ', t('settings.notificationsEnable')),
            ),
      room.push &&
        h.li.children(
          h.button
            .attr('type', 'button')
            .class(styles.settingsLink)
            .attr('data-slot', 'test-notification')
            .attr('disabled', room.busy ? '' : undefined)
            .on('click', Message.RequestedRoomAction({ action: RoomAction.TestPush() }))
            .children(
              h.span.children(t('settings.notificationsTest')),
              DisclosureIcon(h, { size: 18 }),
            ),
        ),
    ],
  });
}
