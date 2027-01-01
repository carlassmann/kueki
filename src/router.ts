import type { UI, Child } from './ui/view';
import styles from './router.module.css';
import { link } from './navigation';

import { ActivityScreen, MonitorScreen, SettingsScreen } from './features/room';
import type { RoomData } from './features/room/room';
import type { RoomMedia } from './features/room/media';
import { buttonLook } from './components/ui/button';
import { KuekiMascot } from './KuekiMascot';

export function NotFoundScreen(ui: UI) {
  const { h } = ui;
  const t = ui.t;
  return h.main
    .class(styles.notFound)
    .attr('data-slot', 'not-found')
    .children(
      KuekiMascot(ui, {
        className: styles.notFoundMascot,
        state: 'paused',
        alt: t('notFound.mascotAlt'),
      }),
      h.h1.children(t('notFound.title')),
      h.p.children(t('notFound.body')),
      link(h, '/app')
        .attrs(buttonLook({ variant: 'primary' }))
        .children(t('notFound.action')),
    );
}

export function roomScreen(ui: UI, room: RoomData, pathname: string, media: RoomMedia): Child {
  const { events, session, settings, connected } = room;
  return pathname === '/app/settings'
    ? SettingsScreen(ui, room)
    : pathname === '/app/activity'
      ? ActivityScreen(ui.h, {
          key: String(room.watch),
          props: { events, session, settings, connected, locale: ui.locale },
        })
      : MonitorScreen(ui, room, media);
}
