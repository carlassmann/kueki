import * as Cloudflare from '@alchemy.run/cloudflare';
import * as Alchemy from 'alchemy';
import { Effect } from 'effect';

export default Alchemy.Stack(
  'Kueki',
  { providers: Cloudflare.providers(), state: Cloudflare.state() },
  Effect.gen(function* () {
    const stage = yield* Alchemy.Stage;
    const props = workerProps(stage, process.env.KUEKI_ADOPTION_REVIEWED === 'yes');
    const worker = yield* Cloudflare.Worker('Monitor', props).pipe(
      Alchemy.RemovalPolicy.protect(stage === 'production'),
    );
    return { url: worker.url };
  }),
);

export function workerProps(stage: string, reviewed = false) {
  const production = stage === 'production';
  if (!production && !/^(?:preview|pr-[1-9]\d*)$/.test(stage))
    throw new Error('Choose preview, pr-N or production explicitly.');
  if (production && !reviewed) throw new Error('Production locked: see docs/hosting.md.');

  return {
    name: production ? 'kueki' : `kueki-${stage}`,
    main: './worker/index.ts',
    compatibility: { date: '2026-09-07', flags: ['nodejs_compat'] },
    workersDev: { enabled: !production, previewsEnabled: false },
    observability: { enabled: true },
    assets: {
      directory: './dist',
      runWorkerFirst: true,
      notFoundHandling: 'single-page-application' as const,
    },
    env: {
      ROOMS: Cloudflare.DurableObject('ROOMS', { className: 'Room', storage: 'sqlite' }),
      REGISTRATION_LIMITER: Cloudflare.RateLimit('REGISTRATION_LIMITER', {
        namespaceId: production ? '1001' : '1002',
        simple: { limit: 30, period: 60 },
      }),
    },
  };
}
