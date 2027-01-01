import type { H, Child } from '../../ui/view';
import { ExpandIcon } from '../../icons';
import './select.css';
export type SelectVariant = 'control' | 'quiet';
export function select(h: H, control: Child, variant: SelectVariant = 'control') {
  return h.span
    .attr('data-component', 'select')
    .attr('data-variant', variant)
    .children(control, ExpandIcon(h, { size: 14, weight: 'bold' }));
}
