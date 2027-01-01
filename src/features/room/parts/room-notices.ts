import type { Message } from '../../../ui/model';
import { status as statusBadge } from '../../../components/ui/status';
import { notice } from '../../../components/ui/notice';
import type { UI } from '../../../ui/view';
import { AlertActiveIcon, BrightIcon, CloseIcon, ConnectionIcon } from '../../../icons';
import type { ConnectionStatus } from '../../../connection';
import type { Alert } from '../../../protocol';
import type { MessageKey } from '../../../intl/messages';
import { button } from '../../../components/ui/button';
import styles from './room-notices.module.css';
import { Tooltip } from '../../../components/ui/tooltip';

const CONNECTION_KEYS = {
  Connecting: 'status.connecting',
  Connected: 'status.connected',
  'Connection lost': 'status.lost',
  'Access removed': 'status.accessRemoved',
  'Room inactive': 'status.inactive',
  'Open in another tab': 'status.openElsewhere',
} as const satisfies Record<ConnectionStatus, MessageKey>;

const CONNECTION_CODES = {
  Connecting: 'connecting',
  Connected: 'connected',
  'Connection lost': 'lost',
  'Access removed': 'accessRemoved',
  'Room inactive': 'inactive',
  'Open in another tab': 'openElsewhere',
} as const satisfies Record<ConnectionStatus, string>;

export function ConnectionIndicator(
  ui: UI,
  {
    connected,
    tipOpen,
    connection,
    parentAwake,
  }: {
    connected: boolean;
    tipOpen: boolean;
    connection: ConnectionStatus;
    parentAwake: boolean;
  },
) {
  const { h } = ui;
  const t = ui.t;
  return (
    // Connection and wake lock share one hit area: both answer "is this screen doing its job?".
    Tooltip(ui, tipOpen, {
      label: parentAwake
        ? `${t(CONNECTION_KEYS[connection])} · ${t('room.screenAwake')}`
        : t(CONNECTION_KEYS[connection]),
      children: h.span.class(styles.connectionIndicator).children(
        statusBadge(h, connected ? 'good' : 'warning')
          .attr('data-slot', 'connection-status')
          .attr('data-status', CONNECTION_CODES[connection])
          .children(h.i),
        parentAwake &&
          h.span
            .class(styles.wakeStatus)
            .attr('data-slot', 'wake-status')
            .children(BrightIcon(h, { size: 14 })),
      ),
    })
  );
}

export function ConnectionNotice(
  ui: UI,
  {
    connection,
    onLeave,
  }: {
    connection: ConnectionStatus;
    onLeave?: Message | undefined;
  },
) {
  const { h } = ui;
  const t = ui.t;
  const message =
    connection === 'Access removed'
      ? t('notice.accessRemoved')
      : connection === 'Open in another tab'
        ? t('notice.openElsewhere')
        : t('notice.connectionUnavailable');

  return notice(h, 'alert', 'div')
    .attr('role', 'alert')
    .attr('data-slot', 'connection-notice')
    .attr('data-status', CONNECTION_CODES[connection])
    .children(
      ConnectionIcon(h, { size: 20 }),
      h.span.children(message),
      onLeave &&
        button(h, { variant: 'secondary', full: true, tone: 'danger' })
          .class(styles.noticeAction)
          .attr('data-slot', 'notice-leave-room')
          .on('click', onLeave)
          .children(t('notice.leaveRoom')),
    );
}

export function ErrorNotice(ui: UI, { error, onDismiss }: { error: string; onDismiss: Message }) {
  const { h } = ui;
  const t = ui.t;
  return notice(h)
    .attr('role', 'alert')
    .attr('data-slot', 'error-notice')
    .children(
      h.span.children(error),
      button(h, { variant: 'icon' })
        .attr('data-slot', 'dismiss-error')
        .attr('aria-label', t('common.dismissError'))
        .on('click', onDismiss)
        .children(CloseIcon(h, { size: 17 })),
    );
}

export function EventNotice(ui: UI, { event, onDismiss }: { event: Alert; onDismiss: Message }) {
  const { h } = ui;
  const t = ui.t;
  const title =
    event.kind === 'noise'
      ? t('event.noise.title')
      : event.kind === 'paused'
        ? t('event.paused.title')
        : t('event.offline.title');
  const detail =
    event.kind === 'offline'
      ? t('event.offline.detail', { name: event.name })
      : event.kind === 'noise'
        ? t('event.noise.detail', { name: event.name })
        : t('event.paused.detail', { name: event.name });

  return notice(h, event.kind === 'noise' ? 'sound' : 'alert', 'div')
    .attr('role', 'alert')
    .attr('data-slot', 'event-notice')
    .attr('data-kind', event.kind)
    .children(
      AlertActiveIcon(h, { size: 20 }),
      h.span.children(h.strong.children(title), h.br, detail),
      button(h, { variant: 'icon' })
        .attr('data-slot', 'dismiss-notice')
        .attr('aria-label', t('notice.dismiss'))
        .on('click', onDismiss)
        .children(CloseIcon(h, { size: 17 })),
    );
}
