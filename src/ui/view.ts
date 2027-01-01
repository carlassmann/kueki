import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import type { Translate } from '../intl/standalone';
import type { Message, Model } from './model';

export type Child<M = Message> = View.Input<M>;
export type H<M = Message> = Html.H<M>;
export type Send = (message: Message) => void;
export interface UI<M = Message> {
  h: H<M>;
  locale: Model['locale'];
  t: Translate;
}
