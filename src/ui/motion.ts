export function reducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Callers set the resting style first so a skipped animation needs no cleanup. */
export function animate(element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
  if (reducedMotion()) return;
  try {
    return element.animate(frames, options);
  } catch {
    // The browser may lack Web Animations or reject a keyframe.
    return undefined;
  }
}
