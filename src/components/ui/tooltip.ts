import { Tooltip as KitTooltip } from 'effect/ui/kit';
import type { UI, Child } from '../../ui/view';
import { Message } from '../../ui/model';
import styles from './tooltip.module.css';
export function Tooltip(
  { h }: UI,
  open: boolean,
  { label, children }: { label: string; children: Child },
) {
  return KitTooltip(h, {
    props: { open, side: 'bottom', sideOffset: 8, collisionPadding: 12 },
    onEmit: {
      RequestedOpen: () => Message.ConnectionTip({ open: true }),
      RequestedClose: () => Message.ConnectionTip({ open: false }),
    },
    view: (tip) =>
      h.span
        .attr('style', 'display:contents')
        .children(
          tip
            .trigger(
              h.button
                .attr('type', 'button')
                .class(styles.connectionTrigger)
                .attr('aria-label', label),
            )
            .children(children),
          tip
            .positioner(h.div.class(styles.tipPositioner))
            .children(tip.popup(h.div.attr('data-slot', 'tooltip')).children(label)),
        ),
  });
}
