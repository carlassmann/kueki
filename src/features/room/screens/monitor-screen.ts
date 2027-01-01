import type { RoomMedia } from '../media';
import { slider } from '../../../components/ui/slider';
import { caption } from '../../../components/ui/text';
import { status as statusBadge } from '../../../components/ui/status';
import { notice } from '../../../components/ui/notice';
import type { UI } from '../../../ui/view';
import { Message, Setting, RoomAction } from '../../../ui/model';
import {
  AlertIcon,
  AlertMutedIcon,
  BabyIcon,
  BrightIcon,
  ForwardIcon,
  MicrophoneIcon,
  ParentIcon,
  PauseIcon,
  SoundIcon,
} from '../../../icons';
import { durationText, relativeTime } from '../../../format';
import type { PublicDevice } from '../../../protocol';
import { AudioMeter } from '../parts/room-components';
import type { RoomData } from '../room';
import { SENSITIVITY_THRESHOLDS } from '../../../noise';
import { KuekiMascot } from '../../../KuekiMascot';
import { describeBaby, describeNest } from '../lib/nest-state';
import { T } from '../../../intl/setup';
import type { MessageKey } from '../../../intl/messages';
import type { AudioStatus } from '../lib/audio-calls';
import { button } from '../../../components/ui/button';
import styles from './monitor-screen.module.css';

const AUDIO_STATUS_KEYS = {
  connecting: 'audio.connecting',
  live: 'audio.live',
  paused: 'audio.paused',
  stopped: 'audio.stopped',
  disconnected: 'audio.disconnected',
  failed: 'audio.failed',
} as const satisfies Record<Exclude<AudioStatus, ''>, MessageKey>;
const SENSITIVITY_KEYS = ['sensitivity.low', 'sensitivity.medium', 'sensitivity.high'] as const;
const SENSITIVITY_DETAIL_KEYS = [
  'sensitivity.lowDetail',
  'sensitivity.mediumDetail',
  'sensitivity.highDetail',
] as const;

export function MonitorScreen(ui: UI, room: RoomData, media: RoomMedia) {
  const { h } = ui;

  return h.section
    .class(styles.monitorPanel)
    .children(room.isBaby ? BabyMonitor(ui, room, media) : ParentMonitor(ui, room, media));
}

function BabyMonitor(ui: UI, room: RoomData, media: RoomMedia) {
  const { h } = ui;
  const t = ui.t;
  const baby = describeBaby(room, t);

  return [
    h.div
      .class(styles.monitorHero)
      .children(
        KuekiMascot(ui, { state: baby.mascot, alt: t('monitor.mascotAlt') }),
        h.h2
          .attr('data-slot', 'monitor-status')
          .attr('data-state', baby.state)
          .children(baby.title),
        h.p.children(room.active ? t('monitor.subtitleMonitoring') : t('monitor.subtitleReady')),
      ),
    h.div.class(styles.meterWrap).children(
      h.div.children(
        h.span.children(t('monitor.roomSound')),
        room.active &&
          h.span
            .attr('data-sound', String(baby.sound))
            .children(baby.sound ? t('monitor.levelLittle') : t('monitor.levelQuiet')),
      ),
      AudioMeter(ui, {
        value: room.active ? room.level : 0,
        threshold: SENSITIVITY_THRESHOLDS[room.sensitivity - 1],
      }),
    ),
    button(h, {
      variant: room.active ? 'soft' : 'primary',
      full: true,
      disabled: room.busy || (!room.active && !room.connected),
    })
      .attr('data-slot', 'monitor-toggle')
      .attr('data-active', String(room.active))
      .prop('onclick', () => void media.controls?.toggleMonitoring())
      .children(
        room.active
          ? PauseIcon(h, { size: 19, weight: 'fill' })
          : MicrophoneIcon(h, { size: 19, weight: 'fill' }),
        ' ',
        room.busy ? t('monitor.opening') : room.active ? t('monitor.pause') : t('monitor.start'),
      ),
    h.div
      .class(styles.babyChecks)
      .children(
        h.span
          .attr('data-on', String(room.active))
          .children(
            MicrophoneIcon(h, { size: 16 }),
            room.active ? t('monitor.micOn') : t('monitor.micOff'),
          ),
        /* While monitoring without a wake lock, the notice below says the same thing with advice. */ !(
          room.active && !room.awake
        ) &&
          h.span
            .attr('data-on', String(room.awake))
            .children(
              BrightIcon(h, { size: 16 }),
              room.awake ? t('monitor.awakeOn') : t('monitor.awakeOff'),
            ),
        h.span
          .attr('data-on', String(room.parents.length > 0))
          .children(
            ParentIcon(h, { size: 16 }),
            t('monitor.parentsOnline', { count: room.parents.length }),
          ),
      ),
    room.active && !room.awake && notice(h).children(t('monitor.keepAwake')),
    h.section.class(styles.monitorCard).children(
      Sensitivity(ui, room.settings, {
        id: 'sensitivity',
        slot: 'baby-sensitivity',
        value: room.sensitivity,
        disabled: !room.connected,
        target: room.session.deviceId,
      }),
    ),
  ];
}

function ParentMonitor(ui: UI, room: RoomData, media: RoomMedia) {
  const { h } = ui;
  const t = ui.t;
  if (room.babies.length === 0)
    return h.div.class(styles.deviceList).children(
      h.div
        .class(styles.emptyNest)
        .attr('data-slot', 'empty-nest')
        .children(
          KuekiMascot(ui, {
            className: styles.emptyNestMascot,
            state: 'quiet',
            alt: t('parent.emptyAlt'),
          }),
          h.h2.children(t('parent.emptyTitle')),
          h.p.children(T(ui, { k: 'parent.emptyBody', components: { br: () => h.br } })),
          button(h, { variant: 'primary' })
            .attr('data-slot', 'empty-nest-invite')
            .on('click', Message.RoomDialog({ modal: 'invite' }))
            .children(t('parent.emptyInvite'), ' ', ForwardIcon(h, { size: 18 })),
        ),
      NotificationReadiness(ui, { room: room }),
    );
  // The baby cards come straight after a compact summary: at night the card is what a parent
  // reaches for, so it must not sit below a hero.
  return h.div.class(styles.deviceList).children(
    /* Without a connection the banner above says everything the summary could. */ room.connected &&
      NestSummary(ui, { room: room }),
    h.div
      .class(styles.deviceGrid)
      .attr('data-count', String(room.babies.length))
      .children(room.babies.map((device) => BabyDevice(ui, room, device, media).key(device.id))),
    NotificationReadiness(ui, { room: room }),
  );
}

function NotificationReadiness(ui: UI, { room }: { room: RoomData }) {
  const { h } = ui;
  const t = ui.t;
  // Live audio is shown on each baby card by its listen button, so this row is only about alerts.
  return h.section
    .class(styles.monitorReadiness)
    .attr('data-slot', 'monitor-readiness')
    .attr('data-on', String(room.push))
    .attr('aria-label', t('readiness.title'))
    .children(
      statusBadge(h, room.push ? 'good' : 'warning').children(
        h.i,
        room.push ? t('readiness.notificationsOn') : t('readiness.notificationsOff'),
      ),
      !room.push &&
        button(h, { variant: 'quiet', size: 'small', disabled: room.busy || !room.connected })
          .attr('data-slot', room.installRequired ? 'open-install-guide' : 'enable-notifications')
          .on(
            'click',
            room.installRequired
              ? Message.Guide({ open: true })
              : Message.RequestedRoomAction({ action: RoomAction.Notify() }),
          )
          .children(
            AlertIcon(h, { size: 17 }),
            room.installRequired ? t('readiness.install') : t('settings.notificationsEnable'),
          ),
    );
}

function BabyDevice(ui: UI, room: RoomData, device: PublicDevice, media: RoomMedia) {
  const { h } = ui;
  const t = ui.t;
  const status = room.audioStatuses[device.id];
  const available = room.connected && device.online && device.monitoring;
  const needsResume = status === 'paused' || status === 'disconnected' || status === 'failed';
  // Anything but off or stopped means the parent still wants this audio, recovering or not.
  const listening = Boolean(status) && status !== 'stopped';
  return h.article
    .class(styles.deviceCard)
    .attr('data-slot', 'device-card')
    .attr('data-device-id', device.id)
    .attr('data-device-name', device.name)
    .children(
      h.div.class(styles.deviceHeading).children(
        h.div.class(styles.deviceIcon).children(BabyIcon(h, { size: 26 })),
        h.div.children(
          h.h3.children(device.name),
          statusBadge(h, available ? 'good' : 'warning')
            .attr('data-slot', 'device-status')
            .attr(
              'data-state',
              !room.connected
                ? 'unknown'
                : !device.online
                  ? 'offline'
                  : device.monitoring
                    ? 'monitoring'
                    : 'paused',
            )
            .children(
              h.i,
              !room.connected
                ? t('parent.deviceUnknown')
                : !device.online
                  ? t('parent.deviceOffline')
                  : device.monitoring
                    ? t('parent.deviceMonitoring')
                    : t('parent.devicePaused'),
            ),
        ),
      ),
      h.div.class(styles.deviceActions).children(
        needsResume &&
          button(h, { variant: 'primary', size: 'small', disabled: !available })
            .attr('data-slot', 'resume-audio')
            .prop('onclick', () =>
              status === 'paused'
                ? media.controls?.resumeAudio(device.id)
                : media.controls?.listenTo(device.id),
            )
            .children(ParentIcon(h, { size: 18 }), h.span.children(t('parent.resumeAudio'))),
        listening
          ? button(h, { variant: 'secondary', size: 'small' })
              .attr('data-slot', 'listen-toggle')
              .attr('data-listening', 'true')
              .prop('onclick', () => media.controls?.stopListeningTo(device.id))
              .children(
                PauseIcon(h, { size: 17, weight: 'fill' }),
                h.span.children(t('parent.stopListening')),
              )
          : button(h, { variant: 'primary', size: 'small', disabled: !available })
              .attr('data-slot', 'listen-toggle')
              .attr('data-listening', 'false')
              .prop('onclick', () => media.controls?.listenTo(device.id))
              .children(ParentIcon(h, { size: 18 }), h.span.children(t('parent.listen'))),
        MuteToggle(ui, { room: room, device: device }),
      ),
      /* The listen button already says whether audio is on, so the line below only speaks up
          for states the button cannot show: connecting, and audio that dropped out. */ h.div
        .class(styles.deviceAudio)
        .attr('data-slot', 'audio-status')
        .attr('data-status', status || 'off')
        .children(
          AudioMeter(ui, {
            value: available ? device.level : 0,
            threshold: SENSITIVITY_THRESHOLDS[device.sensitivity - 1],
          }),
          needsExplaining(status) &&
            h.p
              .class(styles.audioStatus)
              .attr('role', 'status')
              .children(SoundIcon(h, { size: 17 }), t(AUDIO_STATUS_KEYS[status])),
          caption(h, 'span').children(
            device.lastNoise
              ? t('parent.deviceLastSound', { time: relativeTime(device.lastNoise, t) })
              : t('parent.deviceNoSounds'),
          ),
        ),
      h.details
        .class(styles.deviceSensitivity)
        .attr('data-slot', 'sensitivity-details')
        .children(
          h.summary.children(
            t('sensitivity.label'),
            h.span.children(t(SENSITIVITY_KEYS[device.sensitivity - 1]!)),
          ),
          Sensitivity(ui, room.settings, {
            id: `sensitivity-${device.id}`,
            slot: 'device-sensitivity',
            headed: false,
            label: t('parent.deviceSensitivity', { name: device.name }),
            value: device.sensitivity,
            disabled: !room.connected,
            target: device.id,
          }),
        ),
    );
}

function NestSummary(ui: UI, { room }: { room: RoomData }) {
  const { h } = ui;
  const t = ui.t;
  const nest = describeNest(room.babies, room.connected, t);

  return h.section
    .class(styles.nestSummary)
    .attr('data-slot', 'nest-summary')
    .attr('data-state', nest.state)
    .attr('aria-live', 'polite')
    .children(
      KuekiMascot(ui, { state: nest.mascot, alt: t('nest.alt') }),
      h.div.children(h.h2.children(nest.title), h.p.children(nest.detail)),
    );
}

function MuteToggle(ui: UI, { room, device }: { room: RoomData; device: PublicDevice }) {
  const { h } = ui;
  const t = ui.t;
  const muted = room.mutedBabies.includes(device.id);

  return button(h, { variant: 'quiet', size: 'small', disabled: !room.connected })
    .class(styles.muteToggle)
    .attr('data-slot', 'mute-toggle')
    .attr('data-muted', String(muted))
    .attr('aria-pressed', muted ? 'true' : 'false')
    .on(
      'click',
      Message.ChangedSetting({ setting: Setting.Mute({ target: device.id, muted: !muted }) }),
    )
    .children(
      muted ? AlertMutedIcon(h, { size: 17 }) : AlertIcon(h, { size: 17 }),
      h.span.children(muted ? t('mute.muted') : t('mute.mute')),
    );
}

function Sensitivity(
  ui: UI,
  settings: RoomData['settings'],
  {
    disabled,
    headed = true,
    id,
    label,
    slot,
    value,
    target,
  }: {
    disabled?: boolean;
    /** Off under a disclosure that already names the setting and shows its level. */
    headed?: boolean;
    id: string;
    label?: string;
    slot: string;
    value: number;
    target: string;
  },
) {
  const { h } = ui;
  const t = ui.t;

  return h.div.class(styles.sensitivity).children(
    headed &&
      h.label
        .attr('for', id)
        .children(t('sensitivity.label'), ' ', h.span.children(t(SENSITIVITY_KEYS[value - 1]!))),
    slider(h)
      .attr('id', id)
      .attr('data-slot', slot)
      .attr('aria-label', label)
      .attr('aria-describedby', `${id}-description`)
      .attr('aria-valuetext', t(SENSITIVITY_KEYS[value - 1]!))
      .attr('min', '1')
      .attr('max', '3')
      .attr('step', '1')
      .attr('disabled', disabled ? '' : undefined)
      .prop('value', value)
      .attr('style', `--slider-progress:${(value - 1) / (SENSITIVITY_KEYS.length - 1)}`)
      .on('input', ({ value }) =>
        Message.ChangedSetting({
          setting: Setting.Sensitivity({ target, sensitivity: Number(value) }),
        }),
      ),
    caption(h)
      .attr('id', `${id}-description`)
      .children(t(SENSITIVITY_DETAIL_KEYS[value - 1]!)),
    caption(h).children(
      t('sensitivity.hint', {
        after: settings.alertAfterMs
          ? t('sensitivity.hintAfter', { duration: durationText(settings.alertAfterMs, t) })
          : t('sensitivity.hintInstant'),
        cooldown: durationText(settings.cooldownMs, t),
      }),
    ),
  );
}

/** States the listen button cannot show on its own. */
function needsExplaining(status?: AudioStatus): status is Exclude<AudioStatus, ''> {
  return (
    status === 'connecting' ||
    status === 'paused' ||
    status === 'disconnected' ||
    status === 'failed'
  );
}
