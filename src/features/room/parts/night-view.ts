import { Message } from '../../../ui/model';
import type { UI } from '../../../ui/view';
import { KuekiMascot } from '../../../KuekiMascot';
import { describeBaby, describeNest } from '../lib/nest-state';
import type { RoomData } from '../room';
import styles from './night-view.module.css';

/** Dimming covers the whole room with a near-black view that keeps only what matters in the dark:
    the chick and one line of state. Any tap brings the full screen back. */
export function NightView(ui: UI, { room, screenAwake }: { room: RoomData; screenAwake: boolean }) {
  const { h } = ui;

  const t = ui.t;
  const reading = room.isBaby ? describeBaby(room, t) : describeParent(room, t);

  return h.div
    .class(styles.nightView)
    .attr('data-slot', 'night-view')
    .attr('data-state', reading.mascot === 'sound' ? 'sound' : reading.state)
    .children(
      KuekiMascot(ui, { id: 'night-chick', state: reading.mascot, alt: '' }),
      h.strong.children(reading.title),
      /* A dark screen that goes to sleep stops monitoring, so a missing wake lock stays visible. */ !screenAwake &&
        h.em.children(t('monitor.nightAwakeOff')),
      h.span.children(t('monitor.nightHint')),
      /* One button over the whole view: the chick inside is a button too and must not nest. */ h.button
        .attr('type', 'button')
        .class(styles.nightWake)
        .attr('data-slot', 'night-wake')
        .attr('aria-label', t('monitor.restoreBrightness'))
        .on('click', Message.Dimmed({ dim: false })),
    );
}

function describeParent(room: RoomData, t: UI['t']) {
  const nest = describeNest(room.babies, room.connected, t);
  return nest.hearing ? { ...nest, state: 'sound', title: t('nest.titleSound') } : nest;
}
