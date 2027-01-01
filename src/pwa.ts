import type { Send } from './ui/view';
import { Command, Subscription } from 'effect/ui';
import { Effect, Queue, Stream } from 'effect';
import { Message } from './ui/model';

import { translate } from './intl/standalone';
type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };

const SERVICE_WORKER_READY_TIMEOUT_MS = 8_000;
const PUSH_CONFIG_TIMEOUT_MS = 8_000;
const PUSH_SUBSCRIPTION_TIMEOUT_MS = 12_000;

export function standalone() {
  return (
    matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}
export class InstallApp extends Command.Service<InstallApp>()('kueki/InstallApp', {
  success: Message,
}) {}
export class ApplyUpdate extends Command.Service<ApplyUpdate>()('kueki/ApplyUpdate', {}) {}
export function createPwa() {
  let prompt: InstallPrompt | undefined;
  let waiting: ServiceWorker | undefined;
  function update() {
    if (!waiting) return;
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
      once: true,
    });
    waiting.postMessage({ type: 'ACTIVATE' });
  }
  function observe(send: Send) {
    function setWaiting(worker: ServiceWorker) {
      waiting = worker;
      send(Message.UpdateAvailable());
    }
    const listeners = new AbortController();
    const mode = matchMedia('(display-mode: standalone)');
    const sync = () => send(Message.Installed({ installed: mode.matches }));
    mode.addEventListener('change', sync);
    const install = (event: Event) => {
      event.preventDefault();
      prompt = event as InstallPrompt;
      send(Message.InstallAvailable({ available: true }));
    };
    const complete = () => {
      prompt = undefined;
      send(Message.Installed({ installed: true }));
    };
    window.addEventListener('beforeinstallprompt', install);
    window.addEventListener('appinstalled', complete);
    let registration: ServiceWorkerRegistration | undefined;
    let cancelled = false;
    const check = () => {
      // Checking while a worker is still installing makes WebKit install a second copy of the same
      // script and announce an update that does not exist, covering the page with the update toast.
      if (!registration || registration.installing) return;
      if (document.visibilityState === 'visible') void registration.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    if ('serviceWorker' in navigator)
      void navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          if (cancelled) return;
          registration = reg;
          if (reg.waiting) setWaiting(reg.waiting);
          reg.addEventListener(
            'updatefound',
            () => {
              const worker = reg.installing;
              worker?.addEventListener(
                'statechange',
                () => {
                  if (
                    !cancelled &&
                    worker.state === 'installed' &&
                    navigator.serviceWorker.controller
                  )
                    setWaiting(worker);
                },
                { signal: listeners.signal },
              );
            },
            { signal: listeners.signal },
          );
        })
        .catch(() => send(Message.OfflineUnavailable()));
    return () => {
      cancelled = true;
      listeners.abort();
      mode.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
      window.removeEventListener('beforeinstallprompt', install);
      window.removeEventListener('appinstalled', complete);
    };
  }
  async function install() {
    const event = prompt;
    if (!event) return Message.InstallAvailable({ available: false });
    prompt = undefined;
    await event.prompt();
    const choice = await event.userChoice;
    return choice.outcome === 'accepted'
      ? Message.Installed({ installed: true })
      : Message.InstallAvailable({ available: false });
  }
  return {
    changes: Subscription.make(
      'Pwa',
      Stream.callback<Message>((queue) =>
        Effect.callback<never>(() => {
          const stop = observe((message) => {
            Queue.offerUnsafe(queue, message);
          });
          return Effect.sync(stop);
        }),
      ),
    ),
    install: InstallApp.toLayer(
      Effect.succeed(() =>
        Effect.tryPromise(install).pipe(
          Effect.catch(() => Effect.succeed(Message.InstallAvailable({ available: false }))),
        ),
      ),
    ),
    update: ApplyUpdate.toLayer(Effect.succeed(() => Effect.sync(update))),
  };
}
export async function subscribeToPush() {
  if (!('Notification' in window) || !('PushManager' in window))
    throw new Error(translate()('pwa.iosHint'));
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(translate()('pwa.blocked'));
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error(translate()('pwa.gettingReady'))),
        SERVICE_WORKER_READY_TIMEOUT_MS,
      ),
    ),
  ]);
  const response = await fetch('/api/config', {
    signal: AbortSignal.timeout(PUSH_CONFIG_TIMEOUT_MS),
  });
  const { pushKey } = await response.json();
  if (!pushKey) throw new Error(translate()('pwa.notConfigured'));
  const existing = await registration.pushManager.getSubscription();
  const existingKey = existing?.options.applicationServerKey;
  const key = Uint8Array.from(atob(pushKey.replace(/-/g, '+').replace(/_/g, '/')), (char) =>
    char.charCodeAt(0),
  );
  const reusable =
    existingKey &&
    existingKey.byteLength === key.length &&
    new Uint8Array(existingKey).every((byte, index) => byte === key[index]);
  if (existing && !reusable) await existing.unsubscribe();
  const subscription =
    existing && reusable
      ? existing
      : await withTimeout(
          registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }),
          PUSH_SUBSCRIPTION_TIMEOUT_MS,
        );
  return subscription.toJSON();
}

async function withTimeout<T>(operation: Promise<T>, duration: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(translate()('pwa.timeout'))), duration);
      }),
    ]);
  } finally {
    clearTimeout(timer!);
  }
}
