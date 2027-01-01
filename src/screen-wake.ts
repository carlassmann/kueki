export function watchScreenWake(report: (awake: boolean, needsInteraction: boolean) => void) {
  let awake = false,
    interacted = false;
  const supported = 'wakeLock' in navigator;
  function publish() {
    report(awake, supported && !awake && !interacted);
  }
  function setAwake(value: boolean) {
    awake = value;
    publish();
  }
  function setInteracted(value: boolean) {
    interacted = value;
    publish();
  }
  publish();
  let disposed = false;
  let pending = false;
  let lock: WakeLockSentinel | undefined;
  let retry: ReturnType<typeof setTimeout>;
  const acquire = async () => {
    if (
      disposed ||
      pending ||
      (lock && !lock.released) ||
      document.visibilityState !== 'visible' ||
      !navigator.wakeLock
    )
      return;
    pending = true;
    try {
      const next = await navigator.wakeLock.request('screen');
      if (disposed) {
        await next.release();
        return;
      }
      lock = next;
      setAwake(true);
      next.addEventListener('release', () => {
        setAwake(false);
        if (!disposed) retry = setTimeout(() => void acquire(), 1000);
      });
    } catch {
      setAwake(false);
    } finally {
      pending = false;
    }
  };
  const interact = () => {
    setInteracted(true);
    if (document.visibilityState === 'visible') void acquire();
  };
  const visible = () => {
    if (document.visibilityState === 'visible') void acquire();
  };
  const key = () => {
    setInteracted(true);
  };
  document.addEventListener('visibilitychange', visible);
  document.addEventListener('pointerdown', interact);
  document.addEventListener('keydown', key);
  document.addEventListener('touchstart', interact);
  window.addEventListener('focus', visible);

  void acquire();
  return {
    activate: interact,
    dispose: () => {
      disposed = true;
      clearTimeout(retry);
      document.removeEventListener('visibilitychange', visible);
      document.removeEventListener('pointerdown', interact);
      document.removeEventListener('keydown', key);
      document.removeEventListener('touchstart', interact);
      window.removeEventListener('focus', visible);
      void lock?.release();
    },
  };
}
