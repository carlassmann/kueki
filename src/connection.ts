import { HEARTBEAT_MS, OFFLINE_MS, type ServerMessage, type Session } from './protocol';
import { readLocale } from './intl/locale';
import { translate } from './intl/standalone';
import { Option, Context, Effect, Layer, Schema } from 'effect';
import { responses, ServerFrame } from './wire';
import { credentials, type RoomInfo } from './sessions';

const decodeFrame = Schema.decodeUnknownOption(ServerFrame);

export type ConnectionStatus = typeof import('./ui/model').Connection.Type;

const TERMINAL_CLOSE_STATUSES: Partial<Record<number, ConnectionStatus>> = {
  4001: 'Access removed',
  4008: 'Room inactive',
  4009: 'Open in another tab',
};

const INITIAL_RETRY_MS = 500;
const MAX_RETRY_MS = 5_000;
const REQUEST_TIMEOUT_MS = 10_000;

export class RoomConnection {
  private socket?: WebSocket;
  private stopped = false;
  private retry?: ReturnType<typeof setTimeout>;
  private ticker?: ReturnType<typeof setInterval>;
  private lastState = 0;
  private openedAt = 0;
  private attempt = 0;
  private ready = false;
  constructor(
    private session: Session,
    private onMessage: (message: ServerMessage) => void,
    private onStatus: (status: ConnectionStatus) => void,
    private heartbeat: () => { monitoring: boolean; level: number },
  ) {
    this.connect();
  }
  private connect() {
    if (this.stopped) return;
    this.onStatus('Connecting');
    this.openedAt = Date.now();
    const socket = (this.socket = new WebSocket(
      `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/ws?roomId=${encodeURIComponent(this.session.roomId)}`,
    ));
    socket.onopen = () =>
      socket.send(
        JSON.stringify({
          type: 'hello',
          deviceId: this.session.deviceId,
          token: this.session.token,
        }),
      );
    socket.onmessage = (event) => {
      const message = Option.getOrUndefined(decodeFrame(event.data));
      if (!message) {
        socket.close(4000, 'Invalid server message');
        return;
      }
      if (message.type === 'ready') {
        this.ready = true;
        this.attempt = 0;
        this.lastState = Date.now();
        this.onStatus('Connected');
        this.send({ type: 'heartbeat', ...this.heartbeat() });
      }
      if (message.type === 'state') {
        this.lastState = Date.now();
        this.onStatus('Connected');
      }
      this.onMessage(message);
    };
    socket.onclose = (event) => {
      this.ready = false;
      clearInterval(this.ticker);
      if (this.stopped) return;
      const terminalStatus = TERMINAL_CLOSE_STATUSES[event.code];
      if (terminalStatus) {
        this.onStatus(terminalStatus);
        this.stopped = true;
        return;
      }
      this.onStatus('Connection lost');
      const retryDelay = Math.min(INITIAL_RETRY_MS * 2 ** this.attempt++, MAX_RETRY_MS);
      this.retry = setTimeout(() => this.connect(), retryDelay);
    };
    socket.onerror = () => socket.close();
    this.ticker = setInterval(() => {
      if (
        (!this.ready && Date.now() - this.openedAt > OFFLINE_MS) ||
        (this.ready && Date.now() - this.lastState > OFFLINE_MS)
      ) {
        this.ready = false;
        clearInterval(this.ticker);
        socket.onmessage = null;
        socket.onclose = null;
        socket.onerror = null;
        socket.close();
        this.onStatus('Connection lost');
        this.retry = setTimeout(() => this.connect(), INITIAL_RETRY_MS);
      } else this.send({ type: 'heartbeat', ...this.heartbeat() });
    }, HEARTBEAT_MS);
  }
  send(message: Exclude<typeof import('./wire').ClientFrame.Type, { type: 'hello' }>) {
    if (!this.ready || this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ ...message, token: this.session.token }));
    return true;
  }
  close() {
    this.stopped = true;
    clearTimeout(this.retry);
    clearInterval(this.ticker);
    if (this.socket) {
      this.socket.onmessage = null;
      this.socket.onclose = null;
      this.socket.onerror = null;
      this.socket.close();
    }
  }
}
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
type Endpoint = keyof typeof responses;
type Inputs = {
  register: { name: string; role: Session['role']; roomKey?: string; roomName?: string };
  'rename-device': RoomInfo & { target?: string };
  'room-settings': RoomInfo & { settings: import('./protocol').RoomSettings };
  'remove-device': RoomInfo & { target: string };
  'reset-invitation': RoomInfo & { target?: undefined };
  subscription: RoomInfo & { subscription: PushSubscriptionJSON };
  sensitivity: RoomInfo & { target: string; sensitivity: number };
  mute: RoomInfo & { target: string; muted: boolean };
};
type Body<K extends Endpoint> = K extends keyof Inputs ? Inputs[K] : RoomInfo;
type Result<K extends Endpoint> = (typeof responses)[K]['Type'];
const failure = Schema.decodeUnknownOption(Schema.Struct({ error: Schema.String }));
export class MonitorApi extends Context.Service<
  MonitorApi,
  {
    request: <K extends Endpoint>(path: K, body: Body<K>) => Effect.Effect<Result<K>, ApiError>;
  }
>()('kueki/MonitorApi') {
  static readonly live = Layer.succeed(this, {
    request: <K extends Endpoint>(path: K, body: Body<K>) =>
      Effect.gen(function* () {
        const unavailable = () => new ApiError(translate()('common.error.connection'), 0);
        const token = 'deviceId' in body ? credentials(body) : undefined;
        if ('deviceId' in body && !token)
          return yield* Effect.fail(new ApiError(translate()('app.accessRemoved'), 401));
        const response = yield* Effect.tryPromise({
          try: (signal) =>
            fetch(`/api/${path}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...body, token, locale: readLocale() }),
              signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
            }),
          catch: unavailable,
        });
        const result: unknown = yield* Effect.tryPromise({
          try: () => response.json(),
          catch: unavailable,
        });
        if (!response.ok)
          return yield* Effect.fail(
            new ApiError(
              Option.getOrUndefined(failure(result))?.error ||
                translate()('common.error.connection'),
              response.status,
            ),
          );
        return yield* Schema.decodeUnknownEffect(
          responses[path] as Schema.Codec<Result<K>, unknown>,
        )(result).pipe(Effect.mapError(unavailable));
      }),
  });
}
