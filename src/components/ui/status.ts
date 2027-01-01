import type { H } from '../../ui/view';
import './status.css';

export function status(h: H, tone: 'neutral' | 'good' | 'warning') {
  return h.span.attr('data-component', 'status').attr('data-tone', tone);
}
