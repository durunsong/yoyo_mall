import { featureConfig, featureType } from '@/lib/home-feature';
import { safeHomeUrl, translationsSchema } from '@/lib/i18n/campaign';
import type { HomePageModule } from '@/types/home-config';

export function prepareModules(raw: unknown, previous: HomePageModule[] = []) {
  if (!Array.isArray(raw)) return null;
  const ids = new Set<string>();
  const saved = new Map(previous.map(module => [module.id, module]));
  const modules: HomePageModule[] = [];
  for (const item of raw) {
    if (
      !item ||
      typeof item.type !== 'string' ||
      typeof item.enabled !== 'boolean'
    )
      return null;
    if (
      featureType.safeParse(item.type).success &&
      item.config?.confirmed === true &&
      !featureConfig.safeParse(item.config).success
    )
      return null;
    const id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id
        : crypto.randomUUID();
    if (ids.has(id)) return null;
    ids.add(id);
    for (const config of Array.isArray(item.config)
      ? item.config
      : [item.config]) {
      for (const key of [
        'link',
        'linkUrl',
        'image',
        'imageUrl',
        'mobileImage',
      ]) {
        if (config?.[key] && !safeHomeUrl(config[key])) return null;
      }
    }
    const old = saved.get(id);
    if (old && old.type !== item.type) return null;
    const parsed = translationsSchema.safeParse(item.translations ?? {});
    if (!parsed.success) return null;
    const translations = { ...old?.translations };
    for (const lang of ['zh-CN', 'en-US'] as const) {
      const values = parsed.data[lang];
      if (values) translations[lang] = { ...translations[lang], ...values };
    }
    const config =
      old &&
      Array.isArray(old.config) &&
      item.config &&
      !Array.isArray(item.config)
        ? { ...item.config, legacyEntries: old.config }
        : item.config;
    modules.push({ ...old, ...item, config, id, translations });
  }
  return modules;
}
