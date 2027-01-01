import { createIntlToParts } from '@ccssmnn/intl';
import { catalogs } from './messages';
import type { UI, Child } from '../ui/view';
import type { View } from 'effect/ui';
const parts = {
  en: createIntlToParts(catalogs.en, 'en'),
  de: createIntlToParts(catalogs.de, 'de'),
};
export function T<M>(
  ui: UI<M>,
  {
    k,
    components,
  }: {
    k: 'welcome.hero' | 'welcome.mascotHint' | 'activity.empty' | 'parent.emptyBody';
    components: Record<string, (props: { children: Child<M> }) => View.Content<M>>;
  },
) {
  const result: (string | View.Content<M>)[] = [];
  let inner = result;
  for (const part of parts[ui.locale](k)) {
    if (part.type === 'markup') {
      if (part.kind === 'open') inner = [];
      else {
        result.push(components[part.name]!({ children: inner }));
        inner = result;
      }
    } else if (part.type === 'text') {
      inner.push(part.value);
    }
  }
  return result;
}
