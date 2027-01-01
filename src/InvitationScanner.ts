import { notice } from './components/ui/notice';
import type { UI } from './ui/view';
import { Mount } from 'effect/ui';
import { Effect, Stream, Queue } from 'effect';
import { SetupMessage as Message } from './setup';
type Msg = typeof Message.Type;
import { Dialog } from './components/ui/dialog';
import styles from './InvitationScanner.module.css';
import { parseInvitation } from './invitation-link';

const Camera = Mount.makeStream('Camera', {}, (video: HTMLVideoElement) =>
  Stream.callback<Msg>((queue) =>
    Effect.callback<never>(() => {
      const setFailure = (failure: 'camera' | 'invalid') =>
        Queue.offerUnsafe(queue, Message.ScanFailed({ failure }));
      let cancelled = false;
      let stream: MediaStream | undefined;
      let controls: { stop: () => void } | undefined;
      const stop = () => {
        controls?.stop();
        stream?.getTracks().forEach((track) => track.stop());
      };
      async function start() {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
            audio: false,
          });
          if (cancelled) return stop();
          const { BrowserQRCodeReader } = await import('@zxing/browser');
          if (cancelled) return stop();
          controls = await new BrowserQRCodeReader().decodeFromStream(stream, video, (result) => {
            if (!result || cancelled) return;
            let code = result.getText().trim();
            try {
              const url = new URL(code);
              code = parseInvitation(url.hash).code;
            } catch {}
            if (!/^(?:[a-f0-9]{64}\.)?[A-Za-z0-9_-]{20,128}$/.test(code)) {
              setFailure('invalid');
              return;
            }
            cancelled = true;
            stop();
            Queue.offerUnsafe(queue, Message.Scanned({ code }));
          });
          if (cancelled) stop();
        } catch {
          stop();
          if (!cancelled) setFailure('camera');
        }
      }
      void start();
      return Effect.sync(() => {
        cancelled = true;
        stop();
      });
    }),
  ),
);
export function InvitationScanner(ui: UI<Msg>, failure: '' | 'camera' | 'invalid') {
  const { h } = ui;
  const t = ui.t;

  const message =
    failure === 'camera'
      ? t('scanner.cameraUnavailable')
      : failure === 'invalid'
        ? t('scanner.invalid')
        : t('scanner.prompt');

  return Dialog(ui, {
    title: t('scanner.title'),
    slot: 'scanner-dialog',
    close: Message.Scanning({ open: false }),
    children: [
      /* An unusable camera would otherwise leave a full-width black square behind. */ failure !==
        'camera' &&
        h.video
          .onMount(Camera({}))
          .attr('autoPlay', '')
          .prop('muted', true)
          .attr('playsInline', '')
          .class(styles.invitationCamera),
      failure
        ? notice(h)
            .attr('role', 'status')
            .attr('data-slot', 'scanner-status')
            .attr('data-state', 'error')
            .children(message)
        : h.p
            .attr('role', 'status')
            .attr('data-slot', 'scanner-status')
            .attr('data-state', 'scanning')
            .children(message),
    ],
  });
}
