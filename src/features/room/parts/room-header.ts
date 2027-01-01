import { Message } from '../../../ui/model';
import type { UI, Child } from '../../../ui/view';
import { link } from '../../../navigation';
import {
  AddIcon,
  BrightIcon,
  NightIcon,
  ParentIcon,
  SettingsIcon,
  SoundIcon,
} from '../../../icons';
import { button } from '../../../components/ui/button';
import styles from './room-header.module.css';

const ROOM_NAVIGATION = [
  ['/app', 'nav-monitor', 'nav.monitor', ParentIcon],
  ['/app/activity', 'nav-activity', 'nav.activity', SoundIcon],
  ['/app/settings', 'nav-settings', 'nav.settings', SettingsIcon],
] as const;

export function RoomHeader(
  ui: UI,
  {
    roomName,
    roomSwitcher,
    pathname,
    dimmed,
    indicator,
  }: {
    roomName: string;
    roomSwitcher: Child;
    pathname: string;
    dimmed: boolean;
    indicator: Child;
  },
) {
  const { h } = ui;
  const t = ui.t;
  return h.header.attr('data-slot', 'room-header').children(
    link(h, '/app')
      .class(styles.roomBrand)
      .attr('aria-label', t('app.roomHomeLabel'))
      .children(h.img.attr('src', '/icon.svg').attr('alt', '')),
    h.h1
      .attr('data-slot', 'room-title')
      .attr('data-room-name', roomName)
      .attr('aria-label', roomName)
      .children(roomSwitcher),
    h.nav
      .attr('data-slot', 'room-navigation')
      .attr('aria-label', t('nav.roomLabel'))
      .children(
        ROOM_NAVIGATION.map(([to, slot, label, Icon]) =>
          link(h, to, pathname)
            .key(String(to))
            .attr('data-slot', slot)
            .children(
              Icon(h, { size: 19 }),
              /* The label is repeated as a data attribute so CSS can reserve its
                bold width and keep the item from resizing when it turns active. */ h.span
                .attr('data-label', t(label))
                .children(t(label)),
            ),
        ),
      ),
    h.div.class(styles.roomTools).children(
      indicator,
      button(h, { variant: 'icon' })
        .class(styles.roomTool)
        .attr('data-slot', 'dim-toggle')
        .attr('data-on', String(dimmed))
        .attr('aria-pressed', dimmed ? 'true' : 'false')
        .attr('aria-label', dimmed ? t('monitor.restoreBrightness') : t('monitor.dim'))
        .attr('title', dimmed ? t('monitor.restoreBrightness') : t('monitor.dim'))
        .on('click', Message.Dimmed({ dim: !dimmed }))
        .children(dimmed ? BrightIcon(h, { size: 19 }) : NightIcon(h, { size: 19 })),
      button(h, { variant: 'secondary', size: 'small' })
        .class(styles.inviteDeviceButton)
        .attr('data-slot', 'invite-device')
        .attr('aria-label', t('room.inviteDevice'))
        .on('click', Message.RoomDialog({ modal: 'invite' }))
        .children(
          AddIcon(h, { size: 18, weight: 'bold' }),
          h.span.class(styles.inviteDeviceLabel).children(t('room.inviteDevice')),
        ),
    ),
  );
}
