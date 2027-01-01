# Hosting Kueki

## Two phones on your Wi-Fi

```sh
bun run setup:https
bun run build
work run --tailscale https
```

The setup command prints the LAN URL on port 4312. Install and trust the local CA from `/kueki-local-ca.crt` on each phone. On iOS, enable full trust under Settings, General, About, Certificate Trust Settings. The certificates stay local. Never commit or deploy them.

Leave the baby device plugged in with Kueki open and its screen awake, and keep the Mac running while the local backend is in use. Audio on the same network often works without TURN. Restrictive networks need relay credentials.

## Cloudflare

Workers Builds deploys `main` to the existing `kueki` Worker using `wrangler.jsonc`. Keep its production configuration in sync with `alchemy.run.ts` until the adoption below. Alchemy deploys PR previews. The local emulator uses `wrangler dev --local` so existing rooms still resolve under `.data/cloudflare/v3/do/kueki-Room`. Keep that directory intact. Restart `api` after rebuilding `dist` so the emulator reloads the asset manifest.

### Before merging

Keep the previous Worker version, asset build, binding inventory and deployment settings for rollback. Leave existing custom domains, DNS and secrets under their current ownership. Pause the Cloudflare build trigger before transferring production to Alchemy or changing the Wrangler script name.

Run `bun install --frozen-lockfile`, `bun run check`, `bun run build`, `bun run test` and the local browser suite. `bun run ci` also deploys a preview and sends a signoff. Use it only with permission to do both.

Effect 4.2.3 includes the experimental UI modules. Keep them on the same release. Alchemy and its Cloudflare provider are pinned to 2.0.0-beta.88. They request Effect 4.2, but the provider pins Distilled RC 23 packages with an Effect 4.1 peer range. Bun warns about this. The provider imports and the binding tests run locally. Forcing RC 24 or 25 breaks provider imports. Verify the provider in an isolated account before adoption.

### Rehearse on an isolated Worker

1. Authenticate Alchemy to the intended account and check the state store and stage. `Cloudflare.state()` can provision supporting infrastructure. Obtain approval before any cloud command, including a plan.
2. Use a fresh `pr-N` stage. Build `dist` first. Review `bunx alchemy deploy --stage pr-N --dry-run` and confirm only the intended preview resources appear. An existing `kueki-preview` needs a separate adoption review. CI never requests automatic adoption.
3. After approval, deploy the preview with the same stage. Smoke test its URL with `bun run smoke <url>` and run `KUEKI_E2E_ORIGIN=<url> bun run test:e2e`. Check the asset binding, `/app` shell, robots rules, WebSocket upgrade and room persistence across a second upload. Confirm the preview has its own SQLite namespace, rate limiter `1002` and no production credentials.
4. Rehearse adoption on a disposable Worker with the old `v1` migration and saved devices. Compare its namespace ID before and after. Test an old invitation, a rotated invitation and an already paired parent. Check queued alarms after the upload. Retire closed PR previews through their own reviewed Alchemy stages. CI no longer force-deletes scripts by name.

### Adopt production

The existing identity is Worker `kueki`, binding `ROOMS`, class `Room`, SQLite storage. Record the live account, namespace ID, migration tag, script version, routes, secret names and any plain variables. The `records` table and the `room:` prefix for named IDs must stay unchanged. Preserve `REGISTRATION_LIMITER` namespace `1001`, 30 requests per minute, Worker-first assets, compatibility date `2026-09-07`, and disabled workers.dev and preview URLs. Check Alchemy's default compatibility flags as well.

The stack requires `KUEKI_ADOPTION_REVIEWED=yes` for stage `production` and enables replacement and deletion protection. After the rehearsal and authorization, review a production dry run with `--adopt` in the same state store. Use adoption only for the initial transfer. **Stop if the plan would create or replace `kueki`, create, delete, rename or transfer `Room`, replay `v1`, change its namespace, drop a setting or expose a second origin.** If the plan cannot prove reuse, keep the old deployment and resolve the provider behavior before proceeding. Never resolve a conflict by deleting the Worker or its state.

After an approved in-place upload, compare the live identifiers and test existing devices before allowing further builds. Verify [hosted audio and notification behavior](../TESTING.md#before-relying-on-the-hosted-app) on physical devices. Roll back by restoring the recorded Worker version and matching assets on the same script. Keep the namespace and state store intact. Reconcile Alchemy state before resuming automation.

### Secrets

Keep the following values in Cloudflare's secret store. The stack leaves externally managed secrets alone. Verify all five bindings after adoption. Never copy development keys to production or put secret values in stack outputs.

| Secret             | Purpose                                         |
| ------------------ | ----------------------------------------------- |
| VAPID_PUBLIC_KEY   | Browser push subscription key                   |
| VAPID_PRIVATE_KEY  | Server push signing key                         |
| VAPID_SUBJECT      | Contact URI, such as mailto:you@example.com     |
| TURN_KEY_ID        | Cloudflare Realtime TURN key ID                 |
| TURN_KEY_API_TOKEN | Server-only token for issuing relay credentials |

`VAPID_SUBJECT` needs a real HTTPS URL or email. Apple rejects placeholder domains such as `kueki.example` with `BadJwtToken`. Kueki falls back to this repository's public URL.

`bun run setup` generates local VAPID keys and copies the push settings into `.dev.vars`. Keep those keys stable once devices have subscribed, or their subscriptions break.

TURN credentials are issued only to authenticated room devices, cached for five minutes, and valid for 24 hours. Each new listening connection fetches configuration again. A single session running past 24 hours would need credential renewal, which does not exist yet.

Without TURN secrets, Kueki tries a direct WebRTC connection using Cloudflare STUN. With secrets configured, a failed credential request is reported instead of quietly dropping the relay.
