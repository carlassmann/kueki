import type { H } from '../../ui/view';
import './text.css';
export function caption<M>(h: H<M>, as: 'p' | 'span' = 'p') {
  return h[as].attr('data-component', 'caption');
}
export const codeLook = { 'data-component': 'code' } as const;
