import type { UI, Child } from '../../ui/view';
import { Mount } from 'effect/ui';
import { Effect } from 'effect';
import { animate } from '../../ui/motion';
import { CloseIcon } from '../../icons';
import { button } from './button';
import './dialog.css';

export function Dialog<M>(
  ui: UI<M>,
  {
    title,
    close,
    children,
    slot = 'dialog',
  }: {
    title: string;
    close: M | undefined;
    children: Child<M>;
    slot?: string;
  },
) {
  const { h } = ui;
  const t = ui.t;

  return h.dialog
    .key(slot)
    .prop('open', 'modal')
    .attr('data-component', 'dialog')
    .attr('data-slot', slot)
    .attr('aria-label', title)
    .onMount(SheetGestures({}))
    .on('cancel', () => close)
    .prop('onclick', (event: MouseEvent) => {
      if (event.target === event.currentTarget)
        (event.currentTarget as HTMLDialogElement).dispatchEvent(
          new Event('cancel', { cancelable: true }),
        );
    })
    .children(
      h.div.attr('data-component', 'dialog-content').children(
        button(h, { variant: 'icon' })
          .attr('data-slot', 'close-dialog')
          .on('click', () => close)
          .attr('aria-label', t('common.closeDialog'))
          .children(CloseIcon(h, { size: 19 })),
        h.h2.children(title),
        children,
      ),
    );
}
const SHEET_MEDIA_QUERY = '(max-width: 680px)';
const DRAG_START_PX = 8;
const DISMISS_DISTANCE_PX = 96;
const DISMISS_VELOCITY_PX_PER_MS = 0.5;
// Velocity needs a sample from a moment ago; the last move is often the release point itself.
const VELOCITY_WINDOW_MS = 50;
const SETTLE_MS = 320;
const DISMISS_MS = 240;

type Drag = {
  pointerId: number;
  startX: number;
  startY: number;
  offset: number;
  sampleY: number;
  sampleTime: number;
  dragging: boolean;
  frame: number;
};

/** Below the sheet breakpoint the dialog is a bottom sheet, so a downward drag dismisses it. */

const SheetGestures = Mount.make('SheetGestures', {}, (dialog: HTMLDialogElement) =>
  Effect.callback<never>(() => {
    let drag: Drag | null = null;
    let suppressClick = false;
    const close = () => dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    // iOS claims a downward swipe as a scroll unless the gesture cancels it, and only a
    // non-passive listener may do that.
    const keepGesture = (event: TouchEvent) => {
      if (drag?.dragging) event.preventDefault();
    };
    // Intercept before the app root can dispatch to a button or the backdrop.
    // A keyboard click has detail zero and belongs to a separate interaction.
    const interceptClick = (event: MouseEvent) => {
      if (!suppressClick || !event.detail || !event.composedPath().includes(dialog)) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    };
    const settle = () => {
      glideTo(dialog, '', SETTLE_MS);
    };

    const dismiss = () => {
      const exit = glideTo(dialog, 'translateY(100%)', DISMISS_MS);
      if (!exit) return close();
      exit.onfinish = close;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!event.isPrimary) return;
      suppressClick = false;
      if (!matchMedia(SHEET_MEDIA_QUERY).matches) return;
      if (scrolledAway(event.target as Element, dialog)) return;
      drag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        offset: 0,
        sampleY: event.clientY,
        sampleTime: event.timeStamp,
        dragging: false,
        frame: 0,
      };
    };

    const onPointerMove = (event: PointerEvent) => {
      const state = drag;

      if (!state || event.pointerId !== state.pointerId) return;
      const dy = event.clientY - state.startY;
      if (Math.hypot(event.clientX - state.startX, dy) >= DRAG_START_PX) suppressClick = true;
      const offset = Math.max(0, dy);
      if (!state.dragging) {
        if (offset < DRAG_START_PX) return;
        state.dragging = true;
        takeOverTransform(dialog);
        dialog.setPointerCapture(event.pointerId);
      }
      if (event.timeStamp - state.sampleTime > VELOCITY_WINDOW_MS) {
        state.sampleY = event.clientY;
        state.sampleTime = event.timeStamp;
      }
      state.offset = offset;
      // Several moves can arrive per frame, and only the last one is worth painting.
      if (!state.frame) {
        state.frame = requestAnimationFrame(() => {
          state.frame = 0;
          dialog.style.transform = `translateY(${state.offset}px)`;
        });
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      const state = drag;

      if (!state || event.pointerId !== state.pointerId) return;
      drag = null;
      if (!state.dragging) return;
      cancelAnimationFrame(state.frame);
      const offset = Math.max(0, event.clientY - state.startY);
      dialog.style.transform = `translateY(${offset}px)`;
      const elapsed = event.timeStamp - state.sampleTime;
      const velocity = elapsed > 0 ? (event.clientY - state.sampleY) / elapsed : 0;
      const flicked = velocity > DISMISS_VELOCITY_PX_PER_MS;
      if (offset > DISMISS_DISTANCE_PX || (flicked && offset > DRAG_START_PX)) dismiss();
      else settle();
    };

    // A cancel before the drag threshold is usually the browser claiming the gesture as a scroll.
    // Settling then would animate a sheet that never moved, overriding its entry animation.
    const onPointerCancel = (event: PointerEvent) => {
      const state = drag;
      if (!state || event.pointerId !== state.pointerId) return;
      drag = null;
      suppressClick = true;
      cancelAnimationFrame(state.frame);
      if (state.dragging) settle();
    };

    const events = new AbortController();
    const { signal } = events;
    dialog.ownerDocument.addEventListener('click', interceptClick, { capture: true, signal });
    dialog.addEventListener('touchmove', keepGesture, { passive: false, signal });
    dialog.addEventListener('pointerdown', onPointerDown, { signal });
    dialog.addEventListener('pointermove', onPointerMove, { signal });
    dialog.addEventListener('pointerup', onPointerUp, { signal });
    dialog.addEventListener('pointercancel', onPointerCancel, { signal });
    return Effect.sync(() => {
      events.abort();
      if (drag) cancelAnimationFrame(drag.frame);
    });
  }),
);
/** Hands the transform from CSS to the drag, leaving the sheet exactly where it is now. */
function takeOverTransform(dialog: HTMLDialogElement) {
  for (const animation of dialog.getAnimations?.() ?? []) animation.finish();
  dialog.setAttribute('data-swiping', 'true');
}

/** Moves the sheet from wherever the finger left it to `transform`, which becomes its resting style. */
function glideTo(dialog: HTMLDialogElement, transform: string, duration: number) {
  const from = dialog.style.transform || 'none';
  dialog.style.transform = transform;
  return animate(dialog, [{ transform: from }, { transform: transform || 'none' }], {
    duration,
    easing: getComputedStyle(dialog).getPropertyValue('--spring').trim() || 'ease-out',
  });
}

function scrolledAway(target: Element, dialog: HTMLDialogElement) {
  for (let node: Element | null = target; node; node = node.parentElement) {
    if (node.scrollTop > 0) return true;
    if (node === dialog) return false;
  }
  return false;
}
