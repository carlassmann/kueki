import type { UI } from './ui/view';
import { Message, SessionAction, type Model } from './ui/model';
import { Mount } from 'effect/ui';
import { Effect } from 'effect';
import { APP_ROUTES } from '../worker/routes';
import type { RoomMedia } from './features/room/media';
import { NotFoundScreen } from './router';
import { link } from './navigation';
import { Toaster } from './toasts';
import { isMobile } from './platform';
import { InstallGuideDialog } from './InstallGuide';
import { Welcome } from './Welcome';
import { Room } from './features/room';
import { ForgetRoomConfirmation, InvitationModal, PrivacyModal, RoomsPopover } from './AppModals';
import { parseInvitation } from './invitation-link';
import { LanguageSelect } from './LanguageSelect';
import { button } from './components/ui/button';
import { ToastArea } from './toast-area';
import styles from './App.module.css';

const Viewport = Mount.make('Viewport', {}, (_: HTMLDivElement) =>
  Effect.callback<never>(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const updateViewport = () => {
      // Pinch zoom also shrinks the visual viewport. Following it would squash the app into the
      // zoomed area instead of magnifying it, so only the keyboard (at scale 1) resizes the shell.
      if (viewport.scale > 1.01) return;
      document.documentElement.style.setProperty(
        '--visual-viewport-top',
        `${viewport.offsetTop}px`,
      );
      document.documentElement.style.setProperty(
        '--visual-viewport-height',
        `${viewport.height}px`,
      );
    };
    updateViewport();
    viewport.addEventListener('resize', updateViewport);
    viewport.addEventListener('scroll', updateViewport);
    return Effect.sync(() => {
      viewport.removeEventListener('resize', updateViewport);
      viewport.removeEventListener('scroll', updateViewport);
      document.documentElement.style.removeProperty('--visual-viewport-top');
      document.documentElement.style.removeProperty('--visual-viewport-height');
    });
  }),
);
export function App(ui: UI, model: Model, media: RoomMedia) {
  const { h, t } = ui;
  const {
    session,
    rooms,
    privacy,
    switching: switchingRoom,
    forgetting: roomToForget,
    switchError,
    joining,
    joinError,
    location: route,
  } = model;
  const switching = switchingRoom || model.registering;
  const incoming = parseInvitation(route.hash).code;
  const existing = rooms.find(
    (room) => incoming === room.roomKey || incoming.startsWith(room.roomId + '.'),
  );
  const appMode = route.pathname.startsWith('/app') || !!incoming;

  const roomSwitcher = RoomsPopover(ui, {
    activeDeviceId: session?.deviceId,
    align: appMode ? 'start' : 'end',
    error: switchError,
    rooms,
    switching,
    open: model.roomsOpen,
  });
  const screen =
    route.pathname !== '/' && !APP_ROUTES.has(route.pathname)
      ? NotFoundScreen(ui)
      : session && appMode
        ? Room(ui, {
            session,
            roomSwitcher,
            monitor: model.monitor,
            pathname: route.pathname,
            media,
            tipOpen: model.tipOpen,
            installRequired: isMobile() && !model.installed,
            offlineError: model.offlineError,
          })
        : Welcome(h, {
            key: route.pathname === '/' ? 'landing' : 'setup:' + route.hash,
            props: {
              location: route,
              locale: model.locale,
              busy: switching,
              error: model.registrationError,
            },
            onEmit: {
              RequestedPage: ({ to }) => Message.RequestedPage({ to }),
              SubmittedRegistration: ({ registration }) =>
                Message.SubmittedRegistration({ registration }),
            },
          });
  return h.div
    .onMount(Viewport({}))
    .attr('data-slot', 'app-shell')
    .attr('data-mode', appMode ? 'app' : 'landing')
    .children(
      !(session && appMode) &&
        h.header.attr('data-slot', 'topbar').children(
          link(h, appMode ? '/app' : '/')
            .attr('data-slot', 'brand')
            .attr('aria-label', t('app.homeLabel'))
            .children(h.img.attr('src', '/icon.svg').attr('alt', ''), 'kueki'),
          (rooms.length > 0 || appMode) &&
            h.div.class(styles.shellActions).children(
              rooms.length > 0 && roomSwitcher,
              appMode &&
                rooms.length === 0 &&
                button(h, { variant: 'quiet', size: 'small' })
                  .attr('data-slot', 'privacy-topbar')
                  .on('click', Message.OpenedPrivacy({ open: true }))
                  .children(t('common.privacy')),
            ),
        ),
      screen,
      h.div
        .onMount(ToastArea({}))
        .children(Toaster(ui, model, { mobileBottom: session ? 104 : 16 })),
      !appMode &&
        h.footer.class(styles.footer).children(
          h.div.class(styles.footerActions).children(
            h.button
              .attr('type', 'button')
              .attr('data-slot', 'privacy')
              .on('click', Message.OpenedPrivacy({ open: true }))
              .children(t('common.privacy')),
            LanguageSelect(ui, { showLabel: false, variant: 'quiet' }),
          ),
          h.nav
            .attr('aria-label', t('nav.projectLinks'))
            .children(
              h.a
                .attr('href', 'https://github.com/carlassmann/kueki')
                .attr('target', '_blank')
                .attr('rel', 'noreferrer')
                .children('GitHub'),
              h.a
                .attr('href', 'https://carlassmann.com')
                .attr('target', '_blank')
                .attr('rel', 'noreferrer')
                .children('carlassmann.com'),
            ),
        ),
      session &&
        incoming &&
        incoming !== session.roomKey &&
        !incoming.startsWith(session.roomId + '.') &&
        InvitationModal(ui, {
          currentRoom: session.roomName,
          error: joinError,
          joining: joining,
          onConfirm: Message.RequestedSession({
            invitation: true,
            action: existing
              ? SessionAction.Activate({ room: existing })
              : SessionAction.Add({ to: '/app/join', hash: route.hash }),
          }),
          onDismiss: Message.RequestedPage({ to: '/app', replace: true }),
        }),
      roomToForget &&
        ForgetRoomConfirmation(ui, {
          room: roomToForget,
          onCancel: Message.ForgotRequested({ room: null }),
          onConfirm: Message.RequestedSession({
            action: SessionAction.Forget({ room: roomToForget }),
          }),
        }),
      privacy && PrivacyModal(ui, { onClose: Message.OpenedPrivacy({ open: false }) }),
      model.guide && InstallGuideDialog(ui, model.canInstall),
    );
}
