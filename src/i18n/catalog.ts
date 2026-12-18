import type { Locale } from './language';
import { messages, type Messages } from './messages/en';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof messages };
    strictKeyChecks: true;
  }
}

export interface LanguagePack {
  messages: Messages;
  places: Readonly<Record<string, string>>;
}

export const english: LanguagePack = { messages, places: {} };
export const packs: Record<Locale, () => Promise<LanguagePack>> = {
  tr: () => import('./messages/tr'),
  en: async () => english,
  'zh-CN': () => import('./messages/zh-cn'),
  'zh-TW': () => import('./messages/zh-tw'),
  ja: () => import('./messages/ja'),
  ko: () => import('./messages/ko'),
  fr: () => import('./messages/fr'),
  de: () => import('./messages/de'),
  es: () => import('./messages/es'),
  'pt-BR': () => import('./messages/pt-br'),
  it: () => import('./messages/it'),
  nl: () => import('./messages/nl'),
  pl: () => import('./messages/pl'),
  ru: () => import('./messages/ru'),
};
