import { caption } from './components/ui/text';
import type { UI } from './ui/view';
import { select } from './components/ui/select';
import { Message } from './ui/model';

import { isLocale } from './intl/locale';
import styles from './LanguageSelect.module.css';

export function LanguageSelect(
  ui: UI,
  {
    showLabel = true,
    variant,
  }: {
    showLabel?: boolean;
    variant?: 'control' | 'quiet';
  },
) {
  const { h } = ui;
  const t = ui.t;
  const locale = ui.locale;

  return h.label.class(styles.languageSelect).children(
    showLabel ? caption(h, 'span').children(t('language.label')) : null,
    select(
      h,
      h.select
        .attr('data-slot', 'language-select')
        .attr('aria-label', t('language.label'))
        .prop('value', locale)
        .on('change', ({ value }) =>
          isLocale(value) ? Message.SelectedLanguage({ locale: value }) : undefined,
        )
        .children(
          h.option.prop('value', 'en').children(t('language.name.en')),
          h.option.prop('value', 'de').children(t('language.name.de')),
        ),
      variant,
    ),
  );
}
