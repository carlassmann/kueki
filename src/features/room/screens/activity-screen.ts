import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Effect, Schema, Layer } from 'effect';
import { Locale } from '../../../ui/model';
import { MonitorApi } from '../../../connection';
import { RoomInfo } from '../../../sessions';
import { translate } from '../../../intl/standalone';
import { caption } from '../../../components/ui/text';
import { notice } from '../../../components/ui/notice';
import { Dialog } from '../../../components/ui/dialog';
import { durationText, eventDay, eventTime } from '../../../format';
import { ConnectionIcon, SoundIcon } from '../../../icons';
import { T } from '../../../intl/setup';
import { button } from '../../../components/ui/button';
import styles from './activity-screen.module.css';
import { KuekiMascot } from '../../../KuekiMascot';

import { Alert, Settings } from '../../../wire';
const Message = UiSchema.TaggedEnum({
  Opened: {},
  Cancelled: {},
  Confirmed: {},
  Cleared: {},
  Failed: { error: Schema.String },
});
class ClearEvents extends Command.Service<ClearEvents>()('kueki/ClearEvents', {
  args: { session: RoomInfo },
  success: Message,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* MonitorApi;
      return ({ session }) =>
        api.request('clear-events', session).pipe(
          Effect.match({
            onSuccess: () => Message.Cleared(),
            onFailure: (e) => Message.Failed({ error: e.message }),
          }),
        );
    }),
  );
}
const closed = { confirming: false, clearing: false, error: '' };
export const ActivityScreen = Html.component({
  name: 'Activity',
  props: Schema.Struct({
    locale: Locale,
    session: RoomInfo,
    settings: Settings,
    connected: Schema.Boolean,
    events: Schema.Array(Alert),
  }),
  model: Schema.Struct({
    confirming: Schema.Boolean,
    clearing: Schema.Boolean,
    error: Schema.String,
  }),
  message: Message,
})
  .make({
    init: () => closed,
    update: {
      Opened: ($) => $.evolve({ confirming: true }),
      Cancelled: ($) => ($.model.clearing ? $ : $.evolve(closed)),
      Confirmed: ($) =>
        $.model.clearing
          ? $
          : $.evolve({ clearing: true, error: '' }).run(
              ClearEvents.make({ session: $.props.session }),
            ),
      Cleared: ($) => $.evolve(closed),
      Failed: ($, { error }) => $.evolve({ clearing: false, error }),
    },
    view: (h, { confirming, clearing, error }) => {
      const { events, session, settings, connected, locale } = h.props;
      const isBaby = session.role === 'baby';
      const t = translate(locale);
      const ui = { h, t, locale };
      return h.section.class(styles.activity).children(
        h.div.class(styles.sectionHeading).children(
          h.div.children(
            h.h2.children(t('activity.title')),
            caption(h, 'span')
              .attr('data-slot', 'activity-window')
              .children(
                settings.retentionMs === 86_400_000
                  ? t('activity.last24h')
                  : t('activity.window', { duration: durationText(settings.retentionMs, t) }),
              ),
          ),
          !isBaby &&
            events.length > 0 &&
            button(h, { variant: 'quiet', size: 'small', disabled: !connected })
              .attr('data-slot', 'clear-activity')
              .on('click', Message.Opened())
              .children(t('activity.clear')),
        ),
        events.length
          ? h.div.class(styles.eventList).children(
              events.map((event) =>
                h.div
                  .class(styles.event)
                  .key(String(event.id))
                  .attr('data-slot', 'activity-event')
                  .attr('data-kind', event.kind)
                  .attr('data-device-name', event.name)
                  .children(
                    h.span
                      .class(styles.eventIcon)
                      .attr('data-tone', event.kind !== 'noise' ? 'warning' : 'default')
                      .children(
                        event.kind === 'noise'
                          ? SoundIcon(h, { size: 17 })
                          : ConnectionIcon(h, { size: 17 }),
                      ),
                    h.div.children(
                      h.strong.children(
                        event.kind === 'noise'
                          ? t('activity.noise')
                          : event.kind === 'paused'
                            ? t('activity.paused')
                            : t('activity.offline'),
                      ),
                      h.span.children(event.name),
                    ),
                    h.time
                      .attr('dateTime', new Date(event.at).toISOString())
                      .children(
                        h.span.class(styles.eventDate).children(eventDay(event.at, locale)),
                        eventTime(event.at, locale),
                      ),
                  ),
              ),
            )
          : h.div
              .class(styles.emptyEvents)
              .attr('data-slot', 'activity-empty')
              .children(
                KuekiMascot(ui, { className: styles.emptyEventsMascot, state: 'quiet', alt: '' }),
                h.p.children(T(ui, { k: 'activity.empty', components: { br: () => h.br } })),
              ),
        confirming &&
          Dialog(ui, {
            title: t('activity.clearTitle'),
            slot: 'clear-activity-dialog',
            close: Message.Cancelled(),
            children: [
              h.p.children(t('activity.clearBody')),
              error && notice(h).attr('role', 'alert').children(error),
              button(h, {
                variant: 'primary',
                full: true,
                tone: 'danger',
                disabled: clearing || !connected,
              })
                .attr('data-slot', 'confirm-clear-activity')
                .on('click', Message.Confirmed())
                .children(t('activity.clear')),
              button(h, { variant: 'secondary', full: true, disabled: clearing })
                .attr('data-slot', 'keep-activity')
                .on('click', Message.Cancelled())
                .children(t('activity.keep')),
            ],
          }),
      );
    },
  })
  .pipe(Component.provide(ClearEvents.layer.pipe(Layer.provide(MonitorApi.live))));
