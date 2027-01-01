import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Effect, Schema, Layer } from 'effect';
import { Locale } from '../../../ui/model';
import { MonitorApi } from '../../../connection';
import { RoomInfo } from '../../../sessions';
import { translate } from '../../../intl/standalone';

import { notice } from '../../../components/ui/notice';
import { button } from '../../../components/ui/button';
import styles from './rename-field.module.css';
const Message = UiSchema.TaggedEnum({
  Edited: { name: Schema.String },
  Submitted: {},
  Cancelled: {},
  Saved: {},
  Failed: { error: Schema.String },
});
const Events = UiSchema.TaggedEnum({ Finished: {} });
const target = {
  session: RoomInfo,
  slot: Schema.Literals(['rename-device', 'rename-own-device', 'rename-room']),
  id: Schema.optionalKey(Schema.String),
};
class Rename extends Command.Service<Rename>()('kueki/Rename', {
  args: { ...target, name: Schema.String },
  success: Message,
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* MonitorApi;
      return ({ slot, id, session, name }) => {
        const request =
          slot === 'rename-room'
            ? api.request('rename-room', { ...session, name })
            : api.request('rename-device', { ...session, name, ...(id ? { target: id } : {}) });
        return request.pipe(
          Effect.match({
            onSuccess: () => Message.Saved(),
            onFailure: (e) => Message.Failed({ error: e.message }),
          }),
        );
      };
    }),
  );
}
export const RenameField = Html.component({
  name: 'RenameField',
  props: Schema.Struct({ ...target, locale: Locale, label: Schema.String, value: Schema.String }),
  model: Schema.Struct({ name: Schema.String, busy: Schema.Boolean, error: Schema.String }),
  message: Message,
  events: Events,
})
  .make({
    init: ({ props }) => ({ name: props.value, busy: false, error: '' }),
    update: {
      Edited: ($, { name }) => $.evolve({ name, error: '' }),
      Submitted: ($) => {
        const name = $.model.name.trim();
        const { slot, id, session, value } = $.props;
        if (!name || name === value || $.model.busy) return $;
        return $.evolve({ busy: true, error: '' }).run(
          Rename.make({ name, slot, session, ...(id ? { id } : {}) }),
        );
      },
      Saved: ($) => $.evolve({ busy: false }).emit(Events.Finished()),
      Failed: ($, { error }) => $.evolve({ busy: false, error }),
      Cancelled: ($) => $.emit(Events.Finished()),
    },
    view: (h, { name, busy, error }) => {
      const { locale, label, value, slot } = h.props;
      const t = translate(locale);
      return h.form
        .class(styles.renameField)
        .attr('data-component', 'rename-field')
        .attr('data-slot', slot)
        .on('submit', Message.Submitted())
        .children(
          h.label.children(
            label,
            h.input
              .attr('required', '')
              .attr('maxLength', '40')
              .attr('data-slot', slot + '-input')
              .value(name)
              .on('input', ({ value }) => Message.Edited({ name: value })),
          ),
          h.div.class(styles.renameActions).children(
            slot === 'rename-device' &&
              button(h, { variant: 'quiet', size: 'small' })
                .on('click', Message.Cancelled())
                .children(t('common.cancel')),
            button(h, {
              size: 'small',
              type: 'submit',
              disabled: busy || !name.trim() || name.trim() === value,
            })
              .attr('data-slot', slot + '-save')
              .children(t('common.save')),
          ),
          error && notice(h).attr('role', 'alert').children(error),
        );
    },
  })
  .pipe(Component.provide(Rename.layer.pipe(Layer.provide(MonitorApi.live))));
