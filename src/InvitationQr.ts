import { Effect, Schema } from 'effect';
import { Mount } from 'effect/ui';
import type { UI } from './ui/view';
import QRCode from 'qrcode';
import { invitationLink } from './invitation-link';
import './InvitationQr.css';

/* Scanners need a light quiet zone and dark modules, so the dark theme dims the
   light side to a warm parchment instead of inverting it. */
const QR_COLORS = {
  light: { dark: '#2c3448', light: '#fffdf9' },
  dark: { dark: '#111620', light: '#d6d1c2' },
};

const DrawCode = Mount.make(
  'DrawCode',
  { args: { url: Schema.String } },
  (element: HTMLDivElement, { url }) =>
    Effect.callback<never>(() => {
      const theme = matchMedia('(prefers-color-scheme: dark)');
      const image = element.querySelector('img')!;
      const error = element.querySelector('p[role=status]')!;
      let generation = 0;
      function draw() {
        const request = ++generation;
        void QRCode.toDataURL(url, {
          width: 512,
          margin: 4,
          errorCorrectionLevel: 'M',
          color: theme.matches ? QR_COLORS.dark : QR_COLORS.light,
        })
          .then((src) => {
            if (generation !== request) return;
            image.src = src;
            image.hidden = false;
            error.setAttribute('hidden', '');
          })
          .catch(() => {
            if (generation === request) error.removeAttribute('hidden');
          });
      }
      draw();
      theme.addEventListener('change', draw);
      return Effect.sync(() => {
        generation++;
        theme.removeEventListener('change', draw);
      });
    }),
);
export function InvitationQr({ h, t }: UI, { code, roomName }: { code: string; roomName: string }) {
  const url = invitationLink(code, roomName);
  return h.div
    .key(url)
    .attr('data-slot', 'invitation-qr')
    .onMount(DrawCode({ url }))
    .children(
      h.img.attr('hidden', '').attr('width', '224').attr('height', '224').attr('alt', t('qr.alt')),
      h.p.children(t('qr.hint')),
      h.p.attr('role', 'status').attr('hidden', '').children(t('qr.unavailable')),
    );
}
