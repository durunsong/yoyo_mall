import { publicRead } from '@/lib/server/public-cache';
import 'server-only';
import { directory, describeStore } from '@/lib/i18n/publication';

import { storefrontFields } from '@/lib/server/storefront-fields';
import { prisma } from '@/lib/prisma';
import {
  SystemSettings,
  defaultSystemSettings,
  mergeSystemSettings,
} from '@/lib/settings/system-settings';

const readSettings = publicRead('store-settings', ['settings'], async () =>
  prisma.systemSettings.findUnique({
    where: { id: 'global' },
    select: (await storefrontFields()).settings,
  }),
);

export async function getSystemSettings(options?: { requireDirectory: boolean }): Promise<SystemSettings> {
  let record;

  try {
    record = await readSettings();
  } catch (error) {
    if (options?.requireDirectory) throw error;
    console.warn('[settings] Falling back to defaults:', error);
    return defaultSystemSettings;
  }

  if (!record) {
    return defaultSystemSettings;
  }

  const { languageDirectory, ...publicSettings } = record;
  const catalog = directory(languageDirectory, record.defaultLanguage);
  const descriptions = describeStore(catalog, record.siteDescription);
  return mergeSystemSettings({
    ...publicSettings,
    defaultLanguage: catalog.defaultLanguage,
    availableLanguages: catalog.available,
    languageNames: catalog.names,
    languageFallbacks: Object.fromEntries(catalog.entries.flatMap(e =>
      e.state==='published' && e.fallback && catalog.available.includes(e.fallback) ? [[e.code,e.fallback]] : [])),
    names: Object.fromEntries(
      describeStore(catalog, record.siteName, 'siteName').fields.map(row => [row.target, row.value ?? record.siteName]),
    ),
    descriptions: Object.fromEntries(
      descriptions.fields.flatMap(row => row.value ? [[row.target, row.value]] : []),
    ),
    preferredLogistics:
      record.preferredLogistics &&
      typeof record.preferredLogistics === 'object' &&
      !Array.isArray(record.preferredLogistics)
        ? (record.preferredLogistics as Record<string, unknown>)
        : null,
    returnPolicyDays: record.returnPolicyDays ?? defaultSystemSettings.returnPolicyDays,
    // 这两个渠道尚未接入完整链路，历史配置也不能让前台误显示为可用。
    alipayEnabled: false,
    wechatPayEnabled: false,
  });
}
