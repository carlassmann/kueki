import type { UI, Child } from './ui/view';
import { Command, Mount, Subscription } from 'effect/ui';
import { Effect, Stream } from 'effect';
import { Message } from './ui/model';
import { AddToHomeIcon, BrowserMenuIcon, CheckIcon, ShareIcon, type IconComponent } from './icons';
import { button } from './components/ui/button';
import { Dialog } from './components/ui/dialog';
import { isAndroid, isIOS, isMobile } from './platform';
import styles from './InstallGuide.module.css';

const NUDGE_DISMISSED_KEY = 'kueki-install-nudge-dismissed';
const NUDGE_SEEN_KEY = 'kueki-install-nudge-seen';
const NUDGE_DELAY_MS = 2600;
const NUDGE_DURATION_MS = 14_000;

export function InstallGuideDialog(ui: UI, canInstall: boolean) {
  const { h } = ui;
  const t = ui.t;
  const steps = installSteps();
  const promptable = canInstall && !isIOS();
  return Dialog(ui, {
    title: t('pwa.installTitle'),
    slot: 'install-guide',
    close: Message.Guide({ open: false }),
    children: [
      h.p.children(t('pwa.installWhy')),
      ...(promptable
        ? [h.p.class(styles.installIntro).children(t('pwa.androidStepPrompt'))]
        : [
            h.p.class(styles.installIntro).children(t('pwa.installStepsIntro')),
            h.ol
              .class(styles.installSteps)
              .children(
                steps.map(({ key, icon: Icon, message }) =>
                  h.li
                    .key(String(key))
                    .children(
                      h.span.class(styles.installStepIcon).children(Icon(h, { size: 18 })),
                      h.span.children(t(message)),
                    ),
                ),
              ),
          ]),
      promptable &&
        button(h, { variant: 'primary', full: true })
          .attr('data-slot', 'install-app')
          .on('click', Message.RequestedInstall())
          .children(t('pwa.installAction')),
      isIOS() && h.p.class(styles.installNote).children(t('pwa.iosNote')),
      !promptable &&
        button(h, { variant: 'secondary', full: true })
          .attr('data-slot', 'install-guide-done')
          .on('click', Message.Guide({ open: false }))
          .children(CheckIcon(h, { size: 17 }), ' ', t('pwa.installDone')),
    ],
  });
}

export function InstallRequiredCard(
  ui: UI,
  {
    children,
  }: {
    children: Child;
  },
) {
  const { h } = ui;
  const t = ui.t;
  return h.div.class(styles.installRequired).children(
    h.p.children(children),
    button(h, { variant: 'primary', size: 'small', full: true })
      .attr('data-slot', 'open-install-guide')
      .on('click', Message.Guide({ open: true }))
      .children(AddToHomeIcon(h, { size: 17 }), ' ', t('pwa.notificationsInstallAction')),
  );
}

export const installNudge = Subscription.make(
  'InstallNudge',
  Stream.fromEffect(
    Effect.gen(function* () {
      if (!isMobile() || nudgeDismissed() || sessionStorage.getItem(NUDGE_SEEN_KEY))
        return yield* Effect.never;
      yield* Effect.sleep(NUDGE_DELAY_MS);
      sessionStorage.setItem(NUDGE_SEEN_KEY, 'true');
      return Message.Nudge({ show: true });
    }),
  ),
);
export const DismissNudge = Command.make('DismissNudge', {}, () =>
  Effect.sync(rememberNudgeDismissed),
);
const HideNudge = Mount.make('HideNudge', {}, (_: HTMLDivElement) =>
  Effect.as(Effect.sleep(NUDGE_DURATION_MS), Message.Nudge({ show: false })),
);
export function Nudge(ui: UI) {
  const { h, t } = ui;
  return h.div
    .onMount(HideNudge({}))
    .attr('data-slot', 'install-nudge')
    .children(
      h.strong.children(t('pwa.installTitle')),
      h.span.children(t('pwa.installNudge')),
      h.div.class(styles.installNudgeActions).children(
        button(h, { variant: 'primary', size: 'small' })
          .attr('data-slot', 'install-nudge-show')
          .on('click', Message.Guide({ open: true }))
          .children(t('pwa.installShowMe')),
        button(h, { variant: 'quiet', size: 'small' })
          .attr('data-slot', 'install-nudge-later')
          .on('click', Message.DismissedNudge())
          .children(t('pwa.installLater')),
      ),
    );
}
function installSteps(): { key: string; icon: IconComponent; message: InstallStepMessage }[] {
  if (isIOS())
    return [
      { key: 'share', icon: ShareIcon, message: 'pwa.iosStepShare' },
      { key: 'add', icon: AddToHomeIcon, message: 'pwa.iosStepAdd' },
      { key: 'open', icon: CheckIcon, message: 'pwa.iosStepOpen' },
    ];
  if (isAndroid())
    return [
      { key: 'menu', icon: BrowserMenuIcon, message: 'pwa.androidStepMenu' },
      { key: 'add', icon: AddToHomeIcon, message: 'pwa.androidStepAdd' },
      { key: 'open', icon: CheckIcon, message: 'pwa.androidStepOpen' },
    ];
  return [
    { key: 'menu', icon: BrowserMenuIcon, message: 'pwa.genericStepMenu' },
    { key: 'add', icon: AddToHomeIcon, message: 'pwa.genericStepAdd' },
    { key: 'open', icon: CheckIcon, message: 'pwa.genericStepOpen' },
  ];
}

type InstallStepMessage =
  | 'pwa.iosStepShare'
  | 'pwa.iosStepAdd'
  | 'pwa.iosStepOpen'
  | 'pwa.androidStepMenu'
  | 'pwa.androidStepAdd'
  | 'pwa.androidStepOpen'
  | 'pwa.genericStepMenu'
  | 'pwa.genericStepAdd'
  | 'pwa.genericStepOpen';

function nudgeDismissed() {
  try {
    return localStorage.getItem(NUDGE_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

function rememberNudgeDismissed() {
  try {
    localStorage.setItem(NUDGE_DISMISSED_KEY, 'true');
  } catch {
    // private browsing: the nudge simply returns next session
  }
}
