import type { H } from '../../ui/view';
import { Button } from 'effect/ui/kit';
import './button.css';

export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'quiet' | 'link' | 'icon';
export type ButtonTone = 'default' | 'danger';
export type ButtonSize = 'medium' | 'small';

export type ButtonLook = {
  variant?: ButtonVariant | undefined;
  tone?: ButtonTone | undefined;
  size?: ButtonSize | undefined;
  full?: boolean | undefined;
};

export function buttonLook({
  variant = 'secondary',
  tone = 'default',
  size = 'medium',
  full = false,
}: ButtonLook = {}) {
  return {
    'data-component': 'button',
    'data-variant': variant,
    'data-tone': tone,
    'data-size': size,
    'data-full': full ? '' : undefined,
  } as const;
}

export function button<M>(
  h: H<M>,
  {
    type = 'button',
    disabled = false,
    ...look
  }: ButtonLook & { type?: 'button' | 'submit'; disabled?: boolean | undefined } = {},
) {
  return Button(h, { props: { type, disabled } }).attrs(buttonLook(look));
}
