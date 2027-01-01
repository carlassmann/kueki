import { Effect, Schema, Queue, Stream, type Context } from 'effect';
import { Mount } from 'effect/ui';
import { Message } from '../../ui/model';
import { Role } from '../../wire';
import type { Send } from '../../ui/view';
import { readRooms } from '../../sessions';
import { refreshSession } from '../../session-actions';
import { watchScreenWake } from '../../screen-wake';
import type { Session, PublicDevice } from '../../protocol';
import { translate } from '../../intl/standalone';
import { errorMessage } from '../../format';
import { SENSITIVITY_THRESHOLDS } from '../../noise';
import { RoomConnection, type MonitorApi } from '../../connection';
import { AudioCalls, type AudioStatus } from './lib/audio-calls';
import { BabyAudio } from './lib/baby-audio';

export type RoomMedia = ReturnType<typeof createRoomMedia>;
// A mount owns the browser handles. User gestures call them synchronously for
// microphone permission and autoplay. Only serializable facts reach the model.
type Api = Context.Service.Shape<typeof MonitorApi>;
export function createRoomMedia(api: Api) {
  let active: ReturnType<typeof connectRoom> | undefined;
  const mount = Mount.makeStream(
    'RoomMedia',
    { args: { watch: Schema.Number, deviceId: Schema.String, role: Role } },
    (element: HTMLDivElement, { watch, deviceId, role }) =>
      Stream.callback<Message>((queue) =>
        Effect.callback<never>(() => {
          // Another tab can change the active room between rendering and mounting.
          const session = readRooms().find(
            (saved) => saved.deviceId === deviceId && saved.role === role,
          );
          if (!session) {
            Queue.offerUnsafe(
              queue,
              Message.ConnectionChanged({ watch, status: 'Access removed' }),
            );
            return;
          }
          const connection = connectRoom(api, element, session, watch, (event) => {
            Queue.offerUnsafe(queue, event);
          });
          active = connection;
          return Effect.sync(() => {
            if (active === connection) active = undefined;
            connection.dispose();
          });
        }),
      ),
  );
  return {
    mount,
    get controls() {
      return active;
    },
  };
}
function connectRoom(
  api: Api,
  element: HTMLDivElement,
  session: Session,
  watch: number,
  dispatch: Send,
) {
  const lifetime = new AbortController();
  const isBaby = session.role === 'baby';
  const setActive = (active: boolean) => dispatch(Message.Monitoring({ watch, active }));
  const setError = (error: string) => dispatch(Message.RoomError({ watch, error }));
  const setBusy = (busy: boolean) => dispatch(Message.RoomBusy({ watch, busy }));
  const wanted = new Set<string>();
  let statuses: Record<string, AudioStatus> = {};
  let devices: PublicDevice[] = [];
  let connected = false,
    stateFresh = false,
    disposed = false;
  const state = { monitoring: false, level: 0 };
  const wake = isBaby
    ? undefined
    : watchScreenWake((awake, needsInteraction) =>
        dispatch(Message.ParentWake({ watch, awake, needsInteraction })),
      );
  function setAudioStatuses(
    change:
      | Record<string, AudioStatus>
      | ((before: Record<string, AudioStatus>) => Record<string, AudioStatus>),
  ) {
    statuses = typeof change === 'function' ? change(statuses) : change;
    dispatch(Message.AudioChanged({ watch, statuses }));
    if (connected && stateFresh) queueMicrotask(retry);
  }
  const baby = new BabyAudio(
    (value) => {
      state.level = value;
      dispatch(Message.Sampled({ watch, level: value }));
    },
    () => room.send({ type: 'noise' }),
    (text) => {
      state.monitoring = false;
      setActive(false);
      setError(text);
      calls.stop();
      room.send({ type: 'heartbeat', monitoring: false, level: 0 });
    },
    (awake) => dispatch(Message.WakeChanged({ watch, awake })),
  );
  const calls = new AudioCalls(
    (target, payload) => room.send({ type: 'signal', target, payload }),
    () => baby.stream,
    element,
    (status, target) => {
      if (target && status === 'stopped') {
        wanted.delete(target);
      }
      setAudioStatuses((current) => {
        if (!target) return {};
        // A replacement call that also fails needs a user retry, not an endless loop.
        const next =
          status === 'disconnected' && current[target] === 'connecting' ? 'failed' : status;
        return { ...current, [target]: next };
      });
    },
    async () =>
      (await Effect.runPromise(api.request('ice', session), { signal: lifetime.signal }))
        .iceServers,
  );
  let signals = Promise.resolve();
  let knownDevices: string[] = [];
  const room = new RoomConnection(
    session,
    (data) => {
      if (data.type === 'state') {
        dispatch(
          Message.Snapshot({
            watch,
            devices: data.devices,
            events: data.events,
            settings: data.settings,
          }),
        );
        const ids = data.devices.map((device) => device.id);
        for (const id of knownDevices) {
          if (!ids.includes(id)) {
            wanted.delete(id);
            calls.stop(id);
          }
        }
        knownDevices = ids;
        devices = data.devices;
        stateFresh = true;
        queueMicrotask(retry);

        baby.alertTiming = data.settings;
        const own = data.devices.find((device) => device.id === session.deviceId);
        if (own) {
          refreshSession(dispatch, {
            ...session,
            name: own.name,
            roomName: data.roomName || session.roomName,
            roomKey: data.roomKey || session.roomKey,
          });

          baby.threshold = SENSITIVITY_THRESHOLDS[own.sensitivity - 1]!;
        }
      }
      if (data.type === 'error') setError(data.message);
      if (data.type === 'signal')
        signals = signals
          .then(() => (disposed ? undefined : calls.receive(data.source, data.payload)))
          .catch((error) => {
            // 'interrupted' tells the other side this was a failure, not a choice to stop, so a
            // parent shows it and offers a retry instead of quietly dropping the baby.
            calls.stop(data.source, 'interrupted');
            // A failed call waits for the user to retry. Left at '' the retry effect would
            // re-offer immediately, and the same signal would fail again in a tight loop.
            if (!isBaby) setAudioStatuses((current) => ({ ...current, [data.source]: 'failed' }));
            setError(errorMessage(error));
          });
    },
    (status) => {
      const wasConnected = connected;
      connected = status === 'Connected';
      if (!connected) stateFresh = false;
      else if (!isBaby && !wasConnected) void renewPush();
      dispatch(Message.ConnectionChanged({ watch, status }));
      if (status !== 'Connected') {
        calls.stop(undefined, 'interrupted');
        setAudioStatuses(
          Object.fromEntries([...wanted].map((id) => [id, 'disconnected' as const])),
        );
      }
      if (
        status === 'Open in another tab' ||
        status === 'Access removed' ||
        status === 'Room inactive'
      ) {
        wanted.clear();
        setAudioStatuses({});
        baby.stop();
        state.monitoring = false;
        setActive(false);
      }
    },
    () => state,
  );
  const pageHide = () => {
    baby.stop();
    calls.stop();
    setActive(false);
    state.monitoring = false;
    room.send({ type: 'heartbeat', monitoring: false, level: 0 });
  };
  window.addEventListener('pagehide', pageHide);

  async function renewPush() {
    try {
      const reg = await navigator.serviceWorker?.ready;
      const sub = await reg?.pushManager?.getSubscription();
      if (!sub || disposed || !connected) return;
      await Effect.runPromise(
        api.request('subscription', { ...session, subscription: sub.toJSON() }),
        { signal: lifetime.signal },
      );
      if (!disposed && connected) dispatch(Message.PushEnabled({ watch, enabled: true }));
    } catch {
      if (!disposed && connected) dispatch(Message.PushEnabled({ watch, enabled: false }));
    }
  }
  async function toggleMonitoring() {
    setError('');
    if (state.monitoring) {
      baby.stop();
      calls.stop();
      state.monitoring = false;
      setActive(false);
      room.send({ type: 'heartbeat', monitoring: false, level: 0 });
      return;
    }
    setBusy(true);
    try {
      await baby.start();
      if (baby.stream) {
        state.monitoring = true;
        setActive(true);
        room.send({ type: 'heartbeat', monitoring: true, level: 0 });
      }
    } catch (error) {
      baby.stop();
      setError(
        error instanceof DOMException && error.name === 'NotAllowedError'
          ? translate()('room.micBlocked')
          : errorMessage(error),
      );
    } finally {
      setBusy(false);
    }
  }
  function listenTo(deviceId: string) {
    setError('');
    wanted.add(deviceId);
    void calls.listen(deviceId).catch((error) => {
      setError(errorMessage(error));
    });
  }

  function stopListeningTo(deviceId: string) {
    wanted.delete(deviceId);
    calls.stop(deviceId);
  }

  function resumeAudio(deviceId: string) {
    setError('');
    void calls.resume(deviceId).catch((error) => setError(errorMessage(error)));
  }
  function retry() {
    // The device list from before an outage may be stale: wait for the first state after
    // reconnecting, or a baby that paused meanwhile gets an offer it has to refuse.
    if (disposed || isBaby || !connected || !stateFresh) return;
    for (const deviceId of wanted) {
      const device = devices.find((candidate) => candidate.id === deviceId);
      if (!device || !device.online || !device.monitoring) continue;
      const status = statuses[deviceId];
      if (status !== 'disconnected' && status !== '') continue;
      void calls.listen(deviceId).catch((error) => {
        setError(errorMessage(error));
      });
    }
  }
  const recover = () => {
    if (document.visibilityState !== 'visible') return;
    for (const deviceId of wanted) {
      const status = statuses[deviceId];
      if (status === 'paused') void calls.resume(deviceId).catch(() => {});
    }
  };
  document.addEventListener('visibilitychange', recover);
  window.addEventListener('focus', recover);
  window.addEventListener('pageshow', recover);
  function dispose() {
    disposed = true;
    lifetime.abort();
    wake?.dispose();
    document.removeEventListener('visibilitychange', recover);
    window.removeEventListener('focus', recover);
    window.removeEventListener('pageshow', recover);

    wanted.clear();
    pageHide();
    room.close();
    window.removeEventListener('pagehide', pageHide);
  }
  return {
    dispose,
    toggleMonitoring,
    listenTo,
    stopListeningTo,
    resumeAudio,
    activate: () => wake?.activate(),
  };
}
