import 'server-only';

import { storefrontFields } from '@/lib/server/storefront-fields';
import { prisma } from '@/lib/prisma';
import {
  SystemSettings,
  defaultSystemSettings,
  mergeSystemSettings,
} from '@/lib/settings/system-settings';

export async function getSystemSettings(): Promise<SystemSettings> {
  let record;

  try {
    record = await prisma.systemSettings.findUnique({
      where: { id: 'global' },
      select: (await storefrontFields()).settings,
    });
  } catch (error) {
    console.warn('[settings] Falling back to defaults:', error);
    return defaultSystemSettings;
  }

  if (!record) {
    return defaultSystemSettings;
  }

  return mergeSystemSettings({
    ...record,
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
