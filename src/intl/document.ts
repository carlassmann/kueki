import { storeLocale, type Locale } from './locale';
import { translate } from './standalone';
import { Mount } from 'effect/ui';
import { Effect, Stream } from 'effect';
import { Locale as LocaleSchema } from '../ui/model';
function setLocale(locale: Locale) {
  storeLocale(locale);
  document.documentElement.lang = locale;
  const t = translate(locale);
  document.title = t('app.title');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('app.description'));
}
export const DocumentLanguage = Mount.make(
  'DocumentLanguage',
  { args: { locale: LocaleSchema } },
  (_: HTMLDivElement, initial, changes) =>
    Effect.gen(function* () {
      setLocale(initial.locale);
      yield* Stream.runForEach(changes, ({ locale }) => Effect.sync(() => setLocale(locale)));
      return yield* Effect.never;
    }),
);
