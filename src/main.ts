import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/fredoka/latin-400.css';
import '@fontsource/fredoka/latin-500.css';
import './style.css';
import { Effect, Layer } from 'effect';
import { MonitorApi } from './connection';
import { SaveSetting } from './features/room/save-setting';
import { Component, Command } from 'effect/ui';
import { BrowserHost, Html } from 'effect/ui/html';
import { Message, Model, initialModel } from './ui/model';
import { update, updateBlocked } from './ui/update';
import { installNudge, DismissNudge } from './InstallGuide';
import { parseInvitation } from './invitation-link';
import { readLocale } from './intl/locale';
import { DocumentLanguage } from './intl/document';
import { translate } from './intl/standalone';
import { route, Navigate, historyChanges } from './navigation';
import { App } from './App';
import { createPwa, standalone, ApplyUpdate, InstallApp } from './pwa';
import { createRoomMedia } from './features/room/media';
import { readRooms, readSession, roomInfo } from './sessions';
import { ChangeSession } from './session-actions';
import { Register } from './setup';
import { RunRoomAction } from './features/room/actions';

Effect.runFork(
  Effect.scoped(
    Effect.gen(function* () {
      const media = createRoomMedia(yield* MonitorApi);
      const pwa = createPwa();
      const session = readSession();
      const initial = initialModel({
        location: route(),
        locale: readLocale(),
        session: session && roomInfo(session),
        rooms: readRooms().map(roomInfo),
        installed: standalone(),
        dim: !!session && localStorage.getItem('kueki-dim') === 'true',
      });
      const Kueki = Html.component({ name: 'Kueki', model: Model, message: Message })
        .make({
          init: () => initial,
          subscriptions: ({ model }) => {
            const { location, installed, session } = model;
            // A toast over a setup form covers its submit button.
            const inForm =
              /^\/app\/(create|join)/.test(location.pathname) ||
              new URLSearchParams(location.searchStr).get('setup') ||
              parseInvitation(location.hash).code;
            return [
              historyChanges,
              pwa.changes,
              ...(!session && !installed && !inForm ? [installNudge] : []),
            ];
          },
          update: ($, event) => {
            if (event._tag === 'RequestedInstall') return $.run(InstallApp.make({}));
            if (event._tag === 'RequestedUpdate')
              return updateBlocked($.model.monitor) ? $ : $.run(ApplyUpdate.make({}));
            if (event._tag === 'ChangedSetting') {
              const { session, monitor } = $.model;
              return session
                ? $.run(SaveSetting.make({ session, watch: monitor.watch, setting: event.setting }))
                : $;
            }
            if (event._tag === 'RequestedPage')
              return $.run(Navigate.make({ to: event.to, replace: event.replace ?? false }));
            const { session, monitor, switching } = $.model;
            const next = $.evolve(update($.model, event));
            // Registration can finish after Back replaces the setup child.
            if (event._tag === 'SubmittedRegistration')
              return switching || $.model.registering
                ? $
                : next.run(Register.make(event.registration));
            if (event._tag === 'DismissedNudge')
              return next.run(Command.asNoop(DismissNudge.make({})));
            if (event._tag === 'RequestedSession') {
              if (switching || $.model.registering) return $;
              return next.run(
                ChangeSession.make({
                  session,
                  watch: monitor.watch,
                  action: event.action,
                  removed: monitor.connection === 'Access removed',
                }),
              );
            }
            if (event._tag === 'RequestedRoomAction') {
              if (!session || monitor.busy) return $;
              return next.run(
                RunRoomAction.make({ session, watch: monitor.watch, action: event.action }),
              );
            }
            return next;
          },
          view: (h, model) =>
            h.div
              .attr('data-slot', 'kueki-root')
              .onMount(DocumentLanguage({ locale: model.locale }))
              .children(App({ h, locale: model.locale, t: translate(model.locale) }, model, media)),
        })
        .pipe(
          Component.provide(
            Layer.mergeAll(
              ChangeSession.layer,
              Register.layer,
              SaveSetting.layer,
              RunRoomAction.layer,
              Navigate.layer,
              pwa.install,
              pwa.update,
            ).pipe(Layer.provide(MonitorApi.live)),
          ),
        );
      const container = document.getElementById('root')!;
      container.replaceChildren();
      yield* BrowserHost.mountEffect(Kueki, {}, container, { head: false });
      yield* Effect.never;
    }).pipe(Effect.provide(MonitorApi.live)),
  ),
);
