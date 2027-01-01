import type { UI, Child } from './ui/view';
import styles from './toasts.module.css';
import { Message, type Model } from './ui/model';
import { updateBlocked } from './ui/update';
import { Nudge } from './InstallGuide';
export function Toaster(ui: UI, model: Model, { mobileBottom }: { mobileBottom: number }) {
  const { h } = ui;
  const t = ui.t;
  const { monitor, updateAvailable, updateDismissed, nudge } = model;
  const blocked = updateBlocked(monitor);
  const entries: {
    id: string;
    title: Child;
    description?: string | undefined;
    action?: { label: string; onClick: Message } | undefined;
    dismiss: Message;
  }[] = [];
  if (updateAvailable && !updateDismissed)
    entries.push({
      id: 'update',
      title: t('pwa.updateTitle'),
      description: blocked ? t('pwa.updateBlocked') : undefined,
      action: blocked
        ? undefined
        : { label: t('pwa.updateAction'), onClick: Message.RequestedUpdate() },
      dismiss: Message.UpdateDismissed(),
    });
  if (nudge)
    entries.push({
      id: 'install',
      title: Nudge(ui),
      dismiss: Message.Nudge({ show: false }),
    });
  return h.div
    .attr('data-slot', 'toaster')
    .attr('aria-live', 'polite')
    .attr('style', `--mobile-bottom:${mobileBottom}px`)
    .children(
      entries.map(({ dismiss, title, id, description, action }) =>
        h.div
          .key(String(id))
          .attr('data-slot', 'toast')
          .children(
            h.div
              .class(styles.content)
              .children(
                h.div.class(styles.title).children(title),
                description && h.div.children(description),
              ),
            action &&
              h.button
                .attr('data-slot', 'toast-action')
                .on('click', action.onClick)
                .children(action.label),
            h.button
              .attr('aria-label', t('common.dismissNotice'))
              .attr('data-slot', 'toast-close')
              .on('click', dismiss)
              .children('×'),
          ),
      ),
    );
}
