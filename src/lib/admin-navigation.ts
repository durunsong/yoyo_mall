import type { OrderStatus } from '@prisma/client';
import type { Locale } from './i18n/locale';
import { isAdmin } from './admin-access';

// Register only shipped pages. Settings tabs stay searchable, not standalone menu items.
const groups = {
  desk: ['工作台', 'Workspace'],
  products: ['商品', 'Catalog'],
  orders: ['订单', 'Orders'],
  customers: ['客户', 'Customers'],
  marketing: ['营销', 'Marketing'],
  store: ['店铺装修', 'Storefront'],
  languages: ['国际化', 'Localization'],
  data: ['数据', 'Reports'],
  system: ['系统', 'System'],
};
type Group = keyof typeof groups;
type Definition = [Group, string, string, string, string];
const pages: Definition[] = [
  ['desk', 'dashboard', '仪表板', 'Dashboard', '首页 概览 统计'],
  ['products', 'products', '商品管理', 'Products', '商品列表 产品 库存 分类'],
  ['orders', 'orders', '订单管理', 'Manage orders', '待处理 订单列表'],
  ['customers', 'users', '用户管理', 'Users', '用户列表 会员 权限'],
  ['marketing','promotions','营销中心','Promotions','优惠券 活动 折扣 coupon'],
  ['marketing', 'newsletter', '邮件订阅', 'Newsletter', '订阅 邮件列表'],
  ['marketing', 'email', '邮件管理', 'Email', '邮箱'],
  ['store', 'home-config', '首页配置', 'Homepage', '模块'],
  ['store', 'home-config/banners', '轮播图', 'Banners', '首页 轮播'],
  ['store', 'footer-config', '页脚配置', 'Footer', 'Footer配置 底部 链接'],
  [
    'languages',
    'products?view=translations',
    '商品翻译',
    'Product translations',
    '译文 多语言 分类',
  ],
  [
    'languages',
    'translations',
    '翻译中心',
    'Translation center',
    '覆盖率 缺译 过期 审核',
  ],
  ['data', 'analytics', '数据分析', 'Analytics', '报表 统计'],
  ['system', 'notifications', '通知管理', 'Notifications', '消息 提醒'],
  ['system', 'settings', '系统设置', 'Settings', '配置'],
  [
    'system',
    'settings#site',
    '网站设置',
    'Site settings',
    '网站名称 网站描述 SEO 语言',
  ],
  [
    'system',
    'settings#payment',
    '支付设置',
    'Payment settings',
    'stripe 支付方式',
  ],
  ['system', 'settings#email', '邮件设置', 'Email settings', 'smtp 邮箱'],
  [
    'system',
    'settings#notifications',
    '通知设置',
    'Notification settings',
    '消息提醒',
  ],
  [
    'system',
    'settings#product-detail',
    '商详配置',
    'Product detail settings',
    '商品详情 商品页',
  ],
  [
    'system',
    'settings#announcements',
    '公告管理',
    'Announcements',
    '公告栏 通知栏',
  ],
];
function entries(role: string | null | undefined, locale: Locale) {
  if (!isAdmin(role)) return [];
  const zh = locale === 'zh-CN';
  return pages.map(([group, path, cn, en, aliases]) => ({
    group,
    parent: groups[group][zh ? 0 : 1],
    id: path.replace('#', '-'),
    type: path.includes('#') ? 'setting' : 'page',
    title: zh ? cn : en,
    url: `/admin/${path}`,
    keywords: [cn, en, aliases, ...groups[group]].join(' ').toLowerCase(),
  }));
}
export function adminEntries(role: string | null | undefined, locale: Locale) {
  return entries(role, locale).filter(e => e.type === 'page');
}
export function searchEntries(
  role: string | null | undefined,
  locale: Locale,
  query: string,
) {
  const term = query.trim().toLowerCase();
  return term
    ? entries(role, locale)
        .filter(e => e.keywords.includes(term))
        .map(({ id, type, title, parent, url }) => ({
          id,
          type,
          title,
          parent,
          url,
        }))
    : [];
}
export function currentEntry(
  menu: ReturnType<typeof adminEntries>,
  path: string,
) {
  const url = new URL(path, 'https://admin.invalid');
  return (
    menu.find(
      e => e.url === url.pathname + '?view=' + url.searchParams.get('view'),
    ) ??
    menu.find(e => e.url === url.pathname) ??
    menu.find(
      e => e.url === '/admin/orders' && url.pathname.startsWith(e.url + '/'),
    )
  );
}
export const orderFilters = [
  'PENDING',
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REFUNDED',
  'ACTIVE',
] as const;
export function queueWhere(status: (typeof orderFilters)[number]): {
  status: OrderStatus | { in: OrderStatus[] };
} {
  return {
    status:
      status === 'ACTIVE'
        ? { in: ['CONFIRMED', 'PROCESSING', 'SHIPPED'] }
        : status,
  };
}
