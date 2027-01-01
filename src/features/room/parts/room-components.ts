import type { UI } from '../../../ui/view';
import { meterFraction } from '../../../noise';
import styles from './room-components.module.css';

const METER_BAR_COUNT = 36;

export function AudioMeter(ui: UI, { value, threshold }: { value: number; threshold?: number }) {
  const { h } = ui;
  const t = ui.t;
  const fraction = meterFraction(value);
  return h.div
    .attr('data-slot', 'meter')
    .attr('style', threshold ? `--meter-threshold:${meterFraction(threshold) * 100}%` : undefined)
    .attr('role', 'meter')
    .attr('aria-label', t('common.audioLevel'))
    .attr('aria-valuemin', String(0))
    .attr('aria-valuemax', String(100))
    .attr('aria-valuenow', String(Math.round(fraction * 100)))
    .children(
      !!threshold &&
        h.i
          .class(styles.meterThreshold)
          .attr('title', t('sensitivity.threshold'))
          .attr('aria-hidden', 'true'),
      Array.from({ length: METER_BAR_COUNT }, (_, index) =>
        h.span
          .key(String(index))
          .attr('data-lit', index < fraction * METER_BAR_COUNT ? '' : undefined)
          .attr('style', `height:${10 + Math.sin(index * 0.65) ** 2 * 17}px`),
      ),
    );
}
