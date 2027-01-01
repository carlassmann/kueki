import type { H } from '../../ui/view';
import './notice.css';

export function notice<M>(h: H<M>, tone: 'alert' | 'sound' = 'alert', as: 'p' | 'div' = 'p') {
  return h[as].attr('data-component', 'notice').attr('data-tone', tone);
}
