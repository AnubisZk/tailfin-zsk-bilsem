import { describe, expect, it, vi } from 'vitest';
import { english, packs, type LanguagePack } from '@/i18n/catalog';
import {
  isLocale,
  LOCALES,
  resolveLocale,
  type LanguageChoice,
  type Locale,
} from '@/i18n/language';
import { createLanguageSession } from '@/i18n/session';
import { deferred } from './deferred';

const options = () => ({
  saved: 'auto',
  languages: ['fr-CA'],
  save: vi.fn<(choice: LanguageChoice) => boolean>(() => true),
});

describe('Interface language', () => {
  it.each(LOCALES)('recognizes the registered browser preference %s', (locale) => {
    expect(resolveLocale([locale, ...LOCALES])).toBe(locale);
  });

  it.each([
    ['zh-Hant-HK', 'zh-TW'],
    ['zh-MO', 'zh-TW'],
    ['zh-TW', 'zh-TW'],
    ['zh-Hans-HK', 'zh-CN'],
    ['zh-SG', 'zh-CN'],
    ['ja-JP', 'ja'],
    ['ko-KR', 'ko'],
    ['de-AT', 'de'],
    ['fr-CA', 'fr'],
    ['pt-PT', 'pt-BR'],
    ['es-MX', 'es'],
    ['en-GB', 'en'],
  ])('resolves %s as %s', (tag, expected) => {
    expect(resolveLocale([tag, 'en'])).toBe(expected);
  });

  it('skips invalid and unsupported browser languages and falls back to English', () => {
    expect(resolveLocale(['not_a_tag', 'th-TH', 'pl-PL', 'it'])).toBe('pl');
    expect(resolveLocale([])).toBe('en');
    expect(resolveLocale(['sv', 'tr'])).toBe('tr');
  });

  it.each([{}, null, 'auto', 'constructor', '__proto__', 'zh-HK', 42])(
    'does not trust a stored value %j',
    async (saved) => {
      expect(isLocale(saved)).toBe(false);
      const session = await createLanguageSession({ ...options(), saved });
      expect(session.snapshot()).toMatchObject({ choice: 'auto', locale: 'fr' });
    },
  );

  it('loads only the selected locale and follows browser changes only while automatic', async () => {
    const params = options();
    const load = vi.fn<(locale: Locale) => Promise<LanguagePack>>((locale) => packs[locale]());
    const s = await createLanguageSession({ ...params, load, saved: 'it' });
    expect(load).toHaveBeenCalledExactlyOnceWith('it');
    expect(params.save).not.toHaveBeenCalled();
    await s.followBrowser(['zh-HK']);
    expect(s.snapshot()).toMatchObject({ locale: 'it', choice: 'it', system: 'zh-TW' });
    await s.select('auto');
    expect(params.save).toHaveBeenCalledExactlyOnceWith('auto');
    expect(s.snapshot().locale).toBe('zh-TW');
    await s.followBrowser(['ja-JP']);
    expect(s.snapshot().locale).toBe('ja');
    expect(params.save).toHaveBeenCalledOnce();
    await s.select('ja');
    expect(s.snapshot().choice).toBe('ja');
    expect(load.mock.calls.flat()).toEqual(['it', 'zh-TW', 'ja']);
  });

  it('finishes the automatic pick with the latest system language, even when the old pack is slow', async () => {
    const params = options();
    const pending = deferred<LanguagePack>();
    const s = await createLanguageSession({
      ...params,
      saved: 'en',
      load: (code) => (code === 'fr' ? pending.promise : packs[code]()),
    });
    const selection = s.select('auto');
    await s.followBrowser(['ru-RU']);
    expect(s.snapshot()).toMatchObject({ choice: 'auto', locale: 'ru', pending: null });
    pending.resolve(await packs.fr());
    expect(await selection).toBe(true);
    expect(params.save).toHaveBeenCalledExactlyOnceWith('auto');
    expect(s.snapshot().locale).toBe('ru');
  });

  it('continues following the browser on cancellation without persisting an interrupted pick', async () => {
    const params = options();
    const pending = deferred<LanguagePack>();
    const s = await createLanguageSession({
      ...params,
      load: (code) => (code === 'ko' ? pending.promise : packs[code]()),
    });
    const selection = s.select('ko');
    await s.followBrowser(['it-IT']);
    expect(s.snapshot()).toMatchObject({ locale: 'fr', system: 'it', pending: 'ko' });
    s.cancel();
    pending.resolve(await packs.ko());
    expect(await selection).toBe(false);
    await vi.waitFor(() => expect(s.snapshot().locale).toBe('it'));
    expect(s.snapshot()).toMatchObject({ choice: 'auto', pending: null });
    expect(params.save).not.toHaveBeenCalled();
  });

  it('never writes a preference during two overlapping system changes', async () => {
    const params = options();
    const pending = deferred<LanguagePack>();
    const s = await createLanguageSession({
      ...params,
      load: (code) => (code === 'de' ? pending.promise : packs[code]()),
    });
    const interrupted = s.followBrowser(['de']);
    await s.followBrowser(['pl-PL']);
    pending.reject(new Error('Old pack unavailable'));
    await interrupted;
    expect(s.snapshot()).toMatchObject({ choice: 'auto', locale: 'pl', problem: null });
    expect(params.save).not.toHaveBeenCalled();
  });

  it('keeps the active pack until the entire new selection is ready', async () => {
    const params = options();
    const pending = deferred<LanguagePack>();
    const s = await createLanguageSession({
      ...params,
      load: (code) => (code === 'de' ? pending.promise : packs[code]()),
    });
    const original = s.snapshot().translator;
    const slow = s.select('de');
    expect(s.snapshot()).toMatchObject({ pending: 'de', locale: 'fr' });
    expect(s.snapshot().translator).toBe(original);
    await s.select('ja');
    pending.resolve(await packs.de());
    expect(await slow).toBe(false);
    expect(s.snapshot()).toMatchObject({
      locale: 'ja',
      choice: 'ja',
      system: 'fr',
      pending: null,
      problem: null,
    });
    expect(params.save).toHaveBeenCalledExactlyOnceWith('ja');
  });

  it('does not publish a cancelled load or notify an unsubscribed view', async () => {
    const params = options();
    const s = await createLanguageSession(params);
    const listener = vi.fn<() => void>();
    const unsubscribe = s.subscribe(listener);
    const pending = s.select('ko');
    s.cancel();
    expect(await pending).toBe(false);
    expect(params.save).not.toHaveBeenCalled();
    expect(s.snapshot()).toMatchObject({ pending: null, locale: 'fr' });
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    await s.select('en');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('ignores a failed request after the user chose a different locale', async () => {
    const pending = deferred<LanguagePack>();
    const s = await createLanguageSession({
      ...options(),
      load: (code) => (code === 'de' ? pending.promise : packs[code]()),
    });
    const slow = s.select('de');
    await s.select('fr');
    pending.reject(new Error('Interrupted download'));
    expect(await slow).toBe(false);
    expect(s.snapshot()).toMatchObject({ choice: 'fr', problem: null, pending: null });
  });

  it('recovers from a missing chunk without destroying the saved choice or current UI', async () => {
    const params = options();
    const load = vi.fn<(code: Locale) => Promise<LanguagePack>>((code) => packs[code]());
    load.mockRejectedValueOnce(new Error('Offline'));
    const s = await createLanguageSession({ ...params, load });
    expect(s.snapshot().translator.t('app.prepare')).toBe(english.messages.app.prepare);
    expect(s.snapshot()).toMatchObject({ problem: 'error', locale: 'en' });
    expect(params.save).not.toHaveBeenCalled();
    expect(await s.select('auto')).toBe(true);
    const previous = s.snapshot().translator;
    load.mockRejectedValueOnce(new Error('Offline'));
    expect(await s.select('zh-CN')).toBe(false);
    expect(s.snapshot().translator).toBe(previous);
    expect(s.snapshot()).toMatchObject({
      problem: 'error',
      choice: 'auto',
      locale: 'fr',
      pending: null,
    });
    expect(params.save).toHaveBeenCalledExactlyOnceWith('auto');
  });

  it('keeps the session warning when an unsaved automatic preference follows the browser', async () => {
    const params = options();
    params.save.mockReturnValue(false);
    const s = await createLanguageSession({ ...params, saved: 'zh-TW' });
    expect(await s.select('auto')).toBe(false);
    const changed = s.followBrowser(['ko']);
    s.cancel();
    await changed;
    expect(s.snapshot()).toMatchObject({ choice: 'auto', locale: 'ko', problem: 'session' });
    expect(params.save).toHaveBeenCalledExactlyOnceWith('auto');
  });

  it('keeps translations usable when browser storage is disabled', async () => {
    const { save, ...params } = options();
    save.mockReturnValueOnce(false).mockImplementationOnce(() => {
      throw new Error('Denied');
    });
    const s = await createLanguageSession({ ...params, save });
    await s.select('ru');
    expect(s.snapshot()).toMatchObject({ choice: 'ru', locale: 'ru', problem: 'session' });
    await s.select('de');
    expect(s.snapshot()).toMatchObject({ choice: 'de', locale: 'de', problem: 'session' });
    await s.select('auto');
    expect(s.snapshot()).toMatchObject({ choice: 'auto', locale: 'fr', problem: null });
  });
});
