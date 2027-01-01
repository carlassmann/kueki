import { Effect, Layer, Schema } from 'effect';
import { RoomId } from '../src/wire';
import {
  type Env,
  hash,
  key,
  json,
  readBody,
  RequestError,
  recover,
  platform,
  Bindings,
} from './shared';
import { serverLocale } from './intl';
import { APP_ROUTES } from './routes';
import type { Locale } from '../src/intl/locale';
export { Room } from './room';

function withIndexing(response: Response, status = response.status, contentType?: string) {
  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', 'noindex');
  if (contentType) headers.set('Content-Type', contentType);
  return new Response(response.body, {
    status,
    statusText: status === 404 ? 'Not Found' : response.statusText,
    headers,
  });
}

async function siteResponse(request: Request, env: Env, url: URL) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (path === '/index.html') return Response.redirect(new URL('/', url), 308);
  if (APP_ROUTES.has(path)) {
    const shell = new URL('/app-shell.txt', url);
    const response = await env.ASSETS.fetch(new Request(shell, request));
    return withIndexing(response, response.status, 'text/html; charset=utf-8');
  }
  if (path === '/app-shell.txt') return new Response('Not found', { status: 404 });

  const response = await env.ASSETS.fetch(request);
  if (path !== '/' && response.headers.get('content-type')?.includes('text/html')) {
    return withIndexing(response, 404);
  }
  return response;
}

export default {
  fetch(request: Request, env: Env) {
    let locale: Locale = 'en';
    const serve = Effect.gen(function* () {
      const bindings = yield* Bindings;
      const url = new URL(request.url);
      if (
        url.hostname === 'www.kueki.app' ||
        (url.hostname === 'kueki.app' && url.protocol !== 'https:')
      ) {
        return Response.redirect(`https://kueki.app${url.pathname}${url.search}`, 308);
      }
      if (!url.pathname.startsWith('/api/'))
        return yield* platform(() => siteResponse(request, bindings, url));

      const origin = request.headers.get('origin');
      const local = ['localhost', '127.0.0.1'].includes(url.hostname);
      const allowed =
        origin === url.origin ||
        (local &&
          origin &&
          /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+):431[0-4]$/.test(
            origin,
          ));
      if (origin && !allowed)
        return yield* Effect.fail(new RequestError('error.originNotAllowed', 403));
      if (url.pathname === '/api/health') return json({ ok: true, runtime: 'cloudflare' });
      if (url.pathname === '/api/config')
        return json({
          pushKey: bindings.VAPID_PUBLIC_KEY || null,
          relayConfigured: !!bindings.TURN_KEY_ID && !!bindings.TURN_KEY_API_TOKEN,
        });
      if (url.pathname === '/api/ws') {
        const roomId = url.searchParams.get('roomId') || '';
        if (!Schema.is(RoomId)(roomId))
          return yield* Effect.fail(new RequestError('error.joinAgain', 401));
        return yield* platform(() =>
          bindings.ROOMS.get(bindings.ROOMS.idFromString(roomId)).fetch(request),
        );
      }
      if (request.method !== 'POST')
        return yield* Effect.fail(new RequestError('error.notFound', 404));
      const body = yield* readBody(request);
      locale = serverLocale(body.locale);
      if (url.pathname === '/api/register') {
        const ip = request.headers.get('CF-Connecting-IP') || 'local';
        if (
          bindings.REGISTRATION_LIMITER &&
          !(yield* platform(() => bindings.REGISTRATION_LIMITER!.limit({ key: ip }))).success
        )
          return yield* Effect.fail(new RequestError('error.tooManyAttempts', 429));
        if (
          body.roomKey !== undefined &&
          (typeof body.roomKey !== 'string' ||
            !/^(?:[a-f0-9]{64}\.)?[A-Za-z0-9_-]{24}$/.test(body.roomKey.trim()))
        )
          return yield* Effect.fail(new RequestError('error.roomNotFoundInvite', 404));
        const roomKey = body.roomKey?.trim() || key();
        const id = roomKey.includes('.')
          ? bindings.ROOMS.idFromString(roomKey.split('.')[0])
          : bindings.ROOMS.idFromName('room:' + hash(roomKey));
        return yield* platform(() =>
          bindings.ROOMS.get(id).fetch(
            new Request(request.url, {
              method: 'POST',
              body: JSON.stringify({ ...body, roomKey, create: !body.roomKey }),
            }),
          ),
        );
      }
      if (!Schema.is(RoomId)(body.roomId))
        return yield* Effect.fail(new RequestError('error.joinAgain', 401));
      return yield* platform(() =>
        bindings.ROOMS.get(bindings.ROOMS.idFromString(body.roomId!)).fetch(
          new Request(request.url, { method: 'POST', body: JSON.stringify(body) }),
        ),
      );
    });
    return Effect.runPromise(
      serve.pipe(
        Effect.provide(Layer.succeed(Bindings, env)),
        Effect.catchCause((cause) => recover(cause, locale)),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
