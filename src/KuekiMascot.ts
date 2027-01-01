import type { UI } from './ui/view';
import { Mount } from 'effect/ui';
import { Effect, Schema, Stream } from 'effect';
import { reducedMotion } from './ui/motion';
import styles from './KuekiMascot.module.css';

export type KuekiMascotState = 'paused' | 'quiet' | 'sound';

const AnimateMascot = Mount.make(
  'AnimateMascot',
  { args: { state: Schema.String, awakeLabel: Schema.String, alt: Schema.String } },
  (button: HTMLButtonElement, initial, changes) =>
    Effect.scoped(
      Effect.gen(function* () {
        const gaze = button.querySelector<SVGGElement>('[data-slot=mascot-gaze]')!;
        const image = button.querySelector('svg')!;
        let interacting = false,
          listening = false,
          awake = false;
        let interactionTimer: number | undefined,
          chirpTimer: number | undefined,
          chirpFrame = 0,
          settleTimer: number | undefined;
        let labels = initial;
        function pose() {
          awake = listening || interacting;
          button.dataset.pose = awake ? 'awake' : 'sleeping';
          image.setAttribute('aria-label', awake ? labels.awakeLabel : labels.alt);
          if (!awake) resetGaze();
        }
        function update(next: typeof initial) {
          labels = next;
          clearTimeout(settleTimer);
          if (next.state === 'quiet' && listening)
            settleTimer = window.setTimeout(() => {
              listening = false;
              pose();
            }, 1400);
          else listening = next.state === 'sound';
          pose();
        }
        function followPointer(event: PointerEvent) {
          if (!awake || event.pointerType !== 'mouse' || reducedMotion()) {
            return;
          }

          const bounds = button.getBoundingClientRect();
          if (!bounds) return;

          const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5;
          const vertical = (event.clientY - bounds.top) / bounds.height - 0.5;
          const x = Math.max(-1, Math.min(1, horizontal * 2)) * 3.5;
          const y = Math.max(-1, Math.min(1, vertical * 2)) * 2.5;
          gaze.style.setProperty('transform', `translate(${x}px, ${y}px)`);
        }

        function resetGaze() {
          gaze.style.removeProperty('transform');
        }

        function wake() {
          clearTimeout(interactionTimer);
          interacting = true;
          pose();
          interactionTimer = window.setTimeout(() => {
            interacting = false;
            pose();
          }, 3200);
        }
        const events = new AbortController();
        const { signal } = events;
        button.addEventListener(
          'pointerenter',
          (e) => {
            if (
              e.pointerType === 'mouse' &&
              matchMedia('(hover: hover) and (pointer: fine)').matches
            )
              wake();
          },
          { signal },
        );
        button.addEventListener(
          'click',
          () => {
            wake();
            clearTimeout(chirpTimer);
            cancelAnimationFrame(chirpFrame);
            delete button.dataset.reaction;
            chirpFrame = requestAnimationFrame(() => {
              button.dataset.reaction = 'chirp';
              chirpTimer = window.setTimeout(() => {
                delete button.dataset.reaction;
              }, 720);
            });
          },
          { signal },
        );
        window.addEventListener('pointermove', followPointer, { signal });
        window.addEventListener('blur', resetGaze, { signal });
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            events.abort();
            clearTimeout(interactionTimer);
            clearTimeout(chirpTimer);
            clearTimeout(settleTimer);
            cancelAnimationFrame(chirpFrame);
          }),
        );
        update(initial);
        yield* Stream.runForEach(changes, (next) => Effect.sync(() => update(next)));
        return yield* Effect.never;
      }),
    ),
);
export function KuekiMascot<M>(
  ui: UI<M>,
  {
    alt,
    className = '',
    id = 'chick',
    state,
  }: {
    alt: string;
    className?: string;
    id?: string;
    state: KuekiMascotState;
  },
) {
  const { h } = ui;
  const t = ui.t;

  return h.button
    .attr('type', 'button')
    .onMount(AnimateMascot({ state, awakeLabel: t('mascot.awake'), alt }))
    .class(`${styles.monitorMascot} ${className}`)
    .attr('data-slot', 'kueki-mascot')
    .attr('data-state', state)
    .attr('aria-label', t('mascot.stir'))
    .children(
      h.svg
        .class(styles.kuekiCharacter)
        .attr('viewBox', '0 0 360 280')
        .attr('role', 'img')
        .children(
          h.defs.children(
            h.radialGradient
              .attr('id', `${id}-down`)
              .attr('cx', '35%')
              .attr('cy', '25%')
              .attr('r', '80%')
              .children(
                h.stop.attr('stop-color', '#fff1b5'),
                h.stop.attr('offset', '0.6').attr('stop-color', '#ffdf87'),
                h.stop.attr('offset', '1').attr('stop-color', '#efbd59'),
              ),
            h.linearGradient
              .attr('id', `${id}-wing`)
              .attr('x1', '0')
              .attr('y1', '0')
              .attr('x2', '0.8')
              .attr('y2', '1')
              .children(
                h.stop.attr('stop-color', '#ffeab0'),
                h.stop.attr('offset', '1').attr('stop-color', '#f3c66f'),
              ),
            h.linearGradient
              .attr('id', `${id}-nest`)
              .attr('x1', '0')
              .attr('y1', '0')
              .attr('x2', '0.3')
              .attr('y2', '1')
              .children(
                h.stop.attr('stop-color', '#bfd8ee'),
                h.stop.attr('offset', '1').attr('stop-color', '#89afd4'),
              ),
            h.radialGradient
              .attr('id', `${id}-blush`)
              .children(
                h.stop.attr('stop-color', '#f5ab94').attr('stop-opacity', '0.8'),
                h.stop.attr('offset', '1').attr('stop-color', '#f5ab94').attr('stop-opacity', '0'),
              ),
          ),
          h.ellipse
            .attr('cx', '184')
            .attr('cy', '254')
            .attr('rx', '107')
            .attr('ry', '10')
            .attr('fill', '#55799e')
            .attr('opacity', '0.13'),
          h.path
            .attr(
              'd',
              'M48 185 Q58 159 92 179 Q186 218 272 176 Q304 155 317 184 Q300 241 183 247 Q69 241 48 185Z',
            )
            .attr('fill', '#7c9fc4'),
          h.g
            .class(styles.kuekiBodyPosture)
            .children(
              h.g
                .class(styles.kuekiBreath)
                .children(
                  h.path
                    .attr(
                      'd',
                      'M150 120 Q196 94 241 115 Q288 136 286 186 Q283 225 218 230 L138 217 Q102 191 119 153Z',
                    )
                    .attr('fill', `url(#${id}-down)`),
                  h.ellipse
                    .attr('cx', '194')
                    .attr('cy', '192')
                    .attr('rx', '53')
                    .attr('ry', '31')
                    .attr('fill', '#fff0b4')
                    .attr('opacity', '0.5'),
                  h.path
                    .attr('d', 'M237 129 l5 -3 M249 141 l5 -2 M252 154 l5 1 M234 147 l4 -2')
                    .class(styles.kuekiFeatherLines),
                ),
            ),
          h.g.class(styles.kuekiHeadPosture).children(
            h.g.class(styles.kuekiHeadBreathe).children(
              h.g
                .class(styles.kuekiTuft)
                .children(
                  h.path
                    .attr(
                      'd',
                      'M130 74 C112 62 109 47 117 47 Q128 46 137 64 C132 43 137 31 144 36 Q156 44 148 71Z',
                    )
                    .attr('fill', `url(#${id}-down)`),
                ),
              h.path
                .attr(
                  'd',
                  'M87 165 C70 143 75 111 89 91 C101 70 122 62 148 64 C179 62 204 81 213 110 C222 137 209 160 194 176 C180 193 147 199 119 188 Q98 181 87 165Z',
                )
                .attr('fill', `url(#${id}-down)`),
              h.path
                .attr('d', 'M91 123 Q96 91 124 83 M130 80 l5 -1')
                .attr('fill', 'none')
                .attr('stroke', '#fff6cf')
                .attr('stroke-width', '4')
                .attr('stroke-linecap', 'round')
                .attr('opacity', '0.55'),
              h.ellipse
                .attr('cx', '107')
                .attr('cy', '158')
                .attr('rx', '20')
                .attr('ry', '15')
                .attr('fill', `url(#${id}-blush)`),
              h.ellipse
                .attr('cx', '180')
                .attr('cy', '152')
                .attr('rx', '21')
                .attr('ry', '16')
                .attr('fill', `url(#${id}-blush)`),
              h.g.children(
                h.g
                  .class(styles.kuekiEyesClosed)
                  .attr('fill', 'none')
                  .attr('stroke', '#52667c')
                  .attr('stroke-width', '4.5')
                  .attr('stroke-linecap', 'round')
                  .children(
                    h.path.attr('d', 'M106 133 Q114 142 124 133'),
                    h.path.attr('d', 'M153 132 Q166 145 178 130'),
                  ),
                h.g.class(styles.kuekiEyesOpen).children(
                  h.g.class(styles.kuekiBlink).children(
                    h.g
                      .class(styles.kuekiGaze)
                      .attr('data-slot', 'mascot-gaze')
                      .children(
                        h.ellipse
                          .attr('cx', '116')
                          .attr('cy', '132')
                          .attr('rx', '6.5')
                          .attr('ry', '10')
                          .attr('fill', '#465b73'),
                        h.ellipse
                          .attr('cx', '166')
                          .attr('cy', '131')
                          .attr('rx', '8')
                          .attr('ry', '12')
                          .attr('fill', '#465b73'),
                        h.g
                          .attr('fill', '#fffdf2')
                          .children(
                            h.ellipse
                              .attr('cx', '118')
                              .attr('cy', '128')
                              .attr('rx', '2.1')
                              .attr('ry', '2.8'),
                            h.ellipse
                              .attr('cx', '169')
                              .attr('cy', '127')
                              .attr('rx', '2.7')
                              .attr('ry', '3.3'),
                            h.circle
                              .attr('cx', '163')
                              .attr('cy', '135')
                              .attr('r', '1.4')
                              .attr('opacity', '0.65'),
                          ),
                      ),
                  ),
                ),
                h.g
                  .class(styles.kuekiBeakReaction)
                  .children(
                    h.g
                      .attr('transform', 'translate(132 151)')
                      .children(
                        h.path
                          .attr('d', 'M-10 0 Q1 -8 13 -2 Q14 3 2 10 Q-5 9 -10 0Z')
                          .attr('fill', '#e9a132'),
                        h.path
                          .class(styles.kuekiBeakLower)
                          .attr('d', 'M-8 2 Q1 7 12 0 Q7 15 1 14 Q-5 12 -8 2Z')
                          .attr('fill', '#d98a2b'),
                        h.path
                          .attr('d', 'M-10 0 Q1 -9 13 -2 Q10 4 2 6 Q-4 5 -10 0Z')
                          .attr('fill', '#ffbf50'),
                        h.path
                          .attr('d', 'M-5 -1 Q1 -4 6 -3')
                          .attr('fill', 'none')
                          .attr('stroke', '#ffdc84')
                          .attr('stroke-width', '2')
                          .attr('stroke-linecap', 'round'),
                      ),
                  ),
              ),
            ),
          ),
          h.g
            .class(styles.kuekiWingPosture)
            .children(
              h.g
                .class(styles.kuekiWingBreathe)
                .children(
                  h.path
                    .attr(
                      'd',
                      'M248 142 C258 151 244 172 238 178 C250 182 241 199 228 202 C232 212 214 222 192 220 C175 222 162 216 159 209 Q184 159 226 144 Q240 139 248 142Z',
                    )
                    .attr('fill', '#c69b4b')
                    .attr('opacity', '0.14')
                    .attr('transform', 'translate(0 3)'),
                  h.path
                    .attr(
                      'd',
                      'M248 139 C258 148 244 169 238 175 C250 179 241 196 228 199 C232 209 214 219 192 217 C175 219 162 213 159 206 Q184 156 226 141 Q240 136 248 139Z',
                    )
                    .attr('fill', `url(#${id}-wing)`),
                  h.path
                    .attr('d', 'M176 192 Q201 158 235 149 M189 197 Q213 181 230 177')
                    .class(styles.kuekiFeatherLines),
                ),
            ),
          h.path
            .attr(
              'd',
              'M48 177 C58 168 76 195 98 207 Q185 257 273 207 C294 194 307 170 317 179 C325 187 309 230 281 245 Q189 286 91 244 C62 231 42 193 48 177Z',
            )
            .attr('fill', `url(#${id}-nest)`),
          h.path
            .attr('d', 'M55 184 Q96 242 180 244 Q261 247 309 186')
            .attr('fill', 'none')
            .attr('stroke', '#d8e8f6')
            .attr('stroke-width', '3')
            .attr('stroke-linecap', 'round')
            .attr('opacity', '0.55'),
          h.path
            .attr('d', 'M106 237 q15 7 31 9 M145 248 l8 1 M251 235 l12 -5')
            .attr('fill', 'none')
            .attr('stroke', '#749bc2')
            .attr('stroke-width', '2')
            .attr('stroke-linecap', 'round')
            .attr('opacity', '0.3'),
          h.g
            .class(styles.kuekiSleepMarks)
            .attr('fill', 'none')
            .attr('stroke', '#7e98b5')
            .attr('stroke-width', '2.4')
            .attr('stroke-linecap', 'round')
            .attr('stroke-linejoin', 'round')
            .children(
              h.path.class(styles.kuekiSleepMark).attr('d', 'M238 84 h9 l-9 10 h9'),
              h.path.class(styles.kuekiSleepMark).attr('d', 'M259 60 h12 l-12 13 h12'),
            ),
          h.g
            .class(styles.kuekiSoundMarks)
            .attr('fill', 'none')
            .attr('stroke', 'currentColor')
            .attr('stroke-width', '3')
            .attr('stroke-linecap', 'round')
            .children(
              h.path.attr('d', 'M278 101 q7 8 0 16'),
              h.path.attr('d', 'M288 94 q13 15 0 30'),
            ),
        ),
    );
}
