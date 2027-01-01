import { Command, Subscription } from 'effect/ui';
import { Schema, Effect, Queue, Stream } from 'effect';
import { Message } from './ui/model';
import type { H } from './ui/view';
import { readSession } from './sessions';
import { parseInvitation } from './invitation-link';
export function route() {
  const { pathname, hash } = location;
  if (pathname === '/' && parseInvitation(hash).code)
    history.replaceState(null, '', '/app/join' + hash);
  if (!readSession() && ['/app/activity', '/app/settings'].includes(pathname))
    history.replaceState(null, '', '/app');
  return {
    pathname: location.pathname.replace(/\/+$/, '') || '/',
    hash: location.hash,
    searchStr: location.search,
  };
}
type Path = '/' | '/app' | '/app/create' | '/app/join' | '/app/settings' | '/app/activity';
export const historyChanges = Subscription.make(
  'History',
  Stream.callback<Message>((queue) =>
    Effect.callback<never>(() => {
      const navigate = () => Queue.offerUnsafe(queue, Message.Navigated({ location: route() }));
      window.addEventListener('popstate', navigate);
      window.addEventListener('hashchange', navigate);
      return Effect.sync(() => {
        window.removeEventListener('popstate', navigate);
        window.removeEventListener('hashchange', navigate);
      });
    }),
  ),
);
export function visit(to: string, replace = false) {
  history[replace ? 'replaceState' : 'pushState'](null, '', to);
  return route();
}
export class Navigate extends Command.Service<Navigate>()('kueki/Navigate', {
  args: { to: Schema.String, replace: Schema.Boolean },
  success: Message,
}) {
  static readonly layer = this.toLayer(
    Effect.succeed(({ to, replace }) =>
      Effect.sync(() => Message.Navigated({ location: visit(to, replace) })),
    ),
  );
}
export function link(h: H, to: Path, current?: string) {
  return h.a
    .attr('href', to)
    .attr('aria-current', current === to ? 'page' : undefined)
    .on(
      'click',
      (e) =>
        e.button || e.meta || e.ctrl || e.shift || e.alt
          ? undefined
          : Message.RequestedPage({ to }),
      { preventDefault: true },
    );
}
