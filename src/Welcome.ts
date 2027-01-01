import { notice } from './components/ui/notice';
import { Mount } from 'effect/ui';
import { Effect } from 'effect';
import { SetupMessage as Message, SetupEvent, Setup, setup } from './setup';
import { Html } from 'effect/ui/html';
import { Schema } from 'effect';
import { Location, Locale } from './ui/model';
import { translate } from './intl/standalone';
import { BabyIcon, BackIcon, ForwardIcon, InviteLinkIcon, ParentIcon } from './icons';
import { InvitationScanner } from './InvitationScanner';
import { KuekiMascot } from './KuekiMascot';

import { T } from './intl/setup';

import { button } from './components/ui/button';
import styles from './Welcome.module.css';
import { codeLook } from './components/ui/text';
import { parseInvitation } from './invitation-link';

// The app shell is sized to the visual viewport, so the bottom edge of the scroll container is the
// top of the keyboard. 'nearest' therefore scrolls by the smallest amount that clears the keyboard
// and does nothing at all while the field is already visible, which is what keeps this from
// flickering. Instant, because iOS fires a resize per keyframe of the keyboard animation and a
// smooth scroll would be restarted by each one.
function scrollFocusedFieldIntoView() {
  const field = document.activeElement;
  if (field instanceof HTMLInputElement)
    field.scrollIntoView({ block: 'nearest', behavior: 'instant' });
}

// iOS Safari shrinks the visual viewport when the on-screen keyboard opens, but it leaves the
// focused field where it was, so it can end up hidden behind the keyboard. Correcting on every
// viewport resize also covers the keyboard changing height (suggestion bar, emoji panel). The app
// shell resizes itself from the same event, so wait a frame for its new height before scrolling.
const Keyboard = Mount.make('SetupKeyboard', {}, (_: HTMLElement) =>
  Effect.callback<never>(() => {
    const viewport = window.visualViewport;
    let frame = 0;
    const correctAfterLayout = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(scrollFocusedFieldIntoView);
    };
    viewport?.addEventListener('resize', correctAfterLayout);
    return Effect.sync(() => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', correctAfterLayout);
    });
  }),
);
export const Welcome = Html.component({
  name: 'Welcome',
  props: Schema.Struct({
    location: Location,
    locale: Locale,
    busy: Schema.Boolean,
    error: Schema.String,
  }),
  model: Setup,
  message: Message,
  events: SetupEvent,
}).make({
  init: ({ props }) => setup(props.location, props.locale),
  update: {
    EnteredName: ($, { name }) => $.evolve({ name }),
    EnteredRoomName: ($, { name }) => $.evolve({ roomName: name }),
    EnteredInvitation: ($, { code }) => $.evolve({ roomKey: code }),
    ChoseRole: ($, { role }) => $.evolve({ chosenRole: role }),
    EditingInvitation: ($, { editing }) => $.evolve({ editingInvitation: editing }),
    Scanning: ($, { open }) => $.evolve({ scanning: open, failure: '' }),
    ScanFailed: ($, { failure }) => $.evolve({ failure }),
    Scanned: ($, { code }) => $.evolve({ roomKey: code, scanning: false, failure: '' }),
    RequestedPage: ($, { to }) => $.emit(SetupEvent.RequestedPage({ to })),
    SubmittedSetup: ($, { role, join }) => {
      const { name, roomName, roomKey } = $.model;
      if (!role || $.props.busy) return $;
      const t = translate($.props.locale);
      return $.evolve({ editingInvitation: null }).emit(
        SetupEvent.SubmittedRegistration({
          registration: {
            role,
            join,
            roomKey,
            roomName,
            name:
              name.trim() ||
              t(role === 'baby' ? 'welcome.defaultBabyName' : 'welcome.defaultParentName'),
          },
        }),
      );
    },
  },
  view: (h, model) => {
    const { location: route, locale } = h.props;
    const appMode = route.pathname !== '/';
    const t = translate(locale);
    const ui = { h, t, locale };
    const { code: invited, roomName: invitedRoom } = parseInvitation(route.hash);
    const legacySetup = new URLSearchParams(route.searchStr).get('setup');
    const mode =
      invited || route.pathname === '/app/join' || legacySetup === 'join'
        ? 'join'
        : route.pathname === '/app/create' || legacySetup === 'create'
          ? 'create'
          : '';
    const { scanning, chosenRole, name, roomKey, roomName } = model;
    const { error, busy } = h.props;
    const editingInvitation = model.editingInvitation ?? !!error;
    // A new room is almost always made on the parent's phone. A joining device could be either, and
    // a wrong guess silently turns the nursery phone into a second parent, so joining asks.
    const role = chosenRole ?? (mode === 'create' ? 'parent' : null);
    return h.main
      .onMount(Keyboard({}))
      .attr('data-slot', 'welcome')
      .attr('data-mode', appMode ? 'onboarding' : 'landing')
      .children(
        !appMode &&
          h.section.attr('data-slot', 'welcome-art').children(
            h.h1.children(
              T(ui, {
                k: 'welcome.hero',
                components: {
                  br: () => h.br,
                  em: ({ children }) => h.em.children(children),
                },
              }),
            ),
            h.div.class(styles.mascotWrap).children(
              h.figure.class(styles.landingMascotState).children(
                KuekiMascot(ui, {
                  className: styles.landingMascot,
                  state: 'quiet',
                  alt: t('welcome.mascotAlt'),
                }),
                h.figcaption.children(
                  T(ui, {
                    k: 'welcome.mascotHint',
                    components: {
                      hint: ({ children }) =>
                        h.span.class(styles.kuekiHoverHint).children(children),
                    },
                  }),
                ),
              ),
            ),
          ),
        h.section.attr('data-slot', 'welcome-content').children(
          !mode
            ? [
                h.h2.children(appMode ? t('welcome.setupTitle') : t('welcome.title')),
                h.p.children(t('welcome.intro')),
                h.div.attr('data-slot', 'welcome-actions').children(
                  button(h, { variant: 'primary' })
                    .attr('data-slot', 'create-room')
                    .on('click', Message.RequestedPage({ to: '/app/create' }))
                    .children(t('welcome.createRoom'), ' ', ForwardIcon(h, { size: 18 })),
                  button(h, { variant: 'secondary' })
                    .attr('data-slot', 'join-room')
                    .on('click', Message.RequestedPage({ to: '/app/join' }))
                    .children(t('welcome.joinRoom'), ' ', InviteLinkIcon(h, { size: 18 })),
                ),
                !appMode &&
                  h.section
                    .attr('data-slot', 'steps')
                    .children(
                      h.h3.children(t('welcome.stepsTitle')),
                      h.ol.children(
                        h.li.children(t('welcome.stepCreate')),
                        h.li.children(t('welcome.stepInvite')),
                        h.li.children(t('welcome.stepListen')),
                      ),
                    ),
              ]
            : h.form
                .on('submit', Message.SubmittedSetup({ role, join: mode === 'join' }))
                .class(styles.setup)
                .children(
                  button(h, { variant: 'quiet' })
                    .class(styles.back)
                    .attr('data-slot', 'back')
                    .on('click', Message.RequestedPage({ to: '/app' }))
                    .children(BackIcon(h, { size: 16 }), ' ', t('welcome.back')),
                  h.h2.children(
                    mode === 'create'
                      ? t('welcome.createRoom')
                      : invitedRoom && roomKey === invited
                        ? t('welcome.joinNamed', { room: invitedRoom })
                        : t('welcome.joinRoom'),
                  ),
                  h.p.children(
                    mode === 'join'
                      ? t(invited ? 'welcome.invitationReady' : 'welcome.joinIntro')
                      : t('welcome.createIntro'),
                  ),
                  mode === 'join'
                    ? [
                        invited &&
                          button(h, { variant: 'link' })
                            .class(styles.changeInvitation)
                            .attr('data-slot', 'change-invitation')
                            .attr('aria-expanded', editingInvitation ? 'true' : 'false')
                            .attr('aria-controls', 'invitation-entry')
                            .on('click', Message.EditingInvitation({ editing: !editingInvitation }))
                            .children(t('welcome.changeInvitation')),
                        h.div
                          .attr('id', 'invitation-entry')
                          .attr('hidden', Boolean(invited) && !editingInvitation ? '' : undefined)
                          .children(
                            h.label.children(
                              t('welcome.invitationCode'),
                              h.input
                                .attr('required', '')
                                .attr('data-slot', 'invitation-code')
                                .attrs(codeLook)
                                .prop('onfocus', scrollFocusedFieldIntoView)
                                .prop('value', roomKey)
                                .on('input', ({ value }) =>
                                  Message.EnteredInvitation({ code: value }),
                                )
                                .attr('placeholder', t('welcome.invitationPlaceholder'))
                                .attr('autoCapitalize', 'none')
                                .attr('autoCorrect', 'off')
                                .attr('spellCheck', String(false)),
                            ),
                            button(h, { variant: 'secondary', full: true })
                              .attr('data-slot', 'scan-qr')
                              .on('click', Message.Scanning({ open: true }))
                              .children(t('welcome.scanQr')),
                          ),
                        scanning && InvitationScanner(ui, model.failure),
                      ]
                    : h.label.children(
                        t('welcome.roomName'),
                        h.input
                          .attr('required', '')
                          .attr('maxLength', String(40))
                          .attr('data-slot', 'room-name')
                          .prop('onfocus', scrollFocusedFieldIntoView)
                          .prop('value', roomName)
                          .on('input', ({ value }) => Message.EnteredRoomName({ name: value })),
                      ),
                  h.fieldset.children(
                    h.legend.children(t('welcome.roleLegend')),
                    h.div.class(styles.rolePicker).children(
                      h.button
                        .attr('type', 'button')
                        .attr('data-slot', 'role-baby')
                        .attr('aria-pressed', role === 'baby' ? 'true' : 'false')
                        .on('click', Message.ChoseRole({ role: 'baby' }))
                        .children(
                          BabyIcon(h, { size: 24 }),
                          h.strong.children(t('welcome.roleBaby')),
                          h.span.children(t('welcome.roleBabyDetail')),
                        ),
                      h.button
                        .attr('type', 'button')
                        .attr('data-slot', 'role-parent')
                        .attr('aria-pressed', role === 'parent' ? 'true' : 'false')
                        .on('click', Message.ChoseRole({ role: 'parent' }))
                        .children(
                          ParentIcon(h, { size: 24 }),
                          h.strong.children(t('welcome.roleParent')),
                          h.span.children(t('welcome.roleParentDetail')),
                        ),
                    ),
                  ),
                  h.label.children(
                    t('welcome.deviceName'),
                    h.input
                      .attr('maxLength', String(40))
                      .attr('data-slot', 'device-name')
                      .prop('onfocus', scrollFocusedFieldIntoView)
                      .prop('value', name)
                      .on('input', ({ value }) => Message.EnteredName({ name: value }))
                      .attr(
                        'placeholder',
                        role === 'baby'
                          ? t('welcome.deviceNameBaby')
                          : t('welcome.deviceNameParent'),
                      ),
                  ),
                  error &&
                    notice(h).attr('role', 'alert').attr('data-slot', 'form-error').children(error),
                  button(h, {
                    variant: 'primary',
                    full: true,
                    type: 'submit',
                    disabled: busy || !role || (mode === 'join' && !roomKey.trim()),
                  })
                    .attr('data-slot', 'submit-room')
                    .children(
                      busy
                        ? t('welcome.submitting')
                        : mode === 'join'
                          ? t('welcome.submitJoin')
                          : t('welcome.submitCreate'),
                      ForwardIcon(h, { size: 18 }),
                    ),
                ),
        ),
      );
  },
});
