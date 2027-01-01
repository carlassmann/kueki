import type { H } from '../../ui/view';
import './slider.css';

export function slider(h: H) {
  return h.input.attr('data-component', 'slider').attr('type', 'range');
}
