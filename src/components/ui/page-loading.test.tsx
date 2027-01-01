import { render, screen } from '@testing-library/react';
import Home from '@/app/zh-CN/(home)/loading';
import EnglishHome from '@/app/en-US/(home)/loading';
import Products from '@/app/products/loading';
import Detail from '@/app/products/[id]/loading';
import Categories from '@/app/categories/loading';
import Deals from '@/app/deals/loading';
import {
  CartItemsSkeleton,
  CartSkeleton,
} from '@/components/cart/cart-skeleton';
import { NotificationsPageSkeleton } from './skeleton';
import DashboardSkeleton from '@/app/admin/dashboard/loading';
import AnalyticsSkeleton from '@/app/admin/analytics/loading';
import BannersSkeleton from '@/app/admin/home-config/banners/loading';
import AdminNotificationsSkeleton from '@/app/admin/notifications/loading';
import SettingsSkeleton from '@/app/admin/settings/loading';
import OrdersPageSkeleton from '@/app/admin/orders/loading';
import OrderDetailSkeleton from '@/app/admin/orders/[id]/loading';
import ProductsPageSkeleton from '@/app/admin/products/loading';
import UserManagementSkeleton from '@/app/admin/users/loading';
import HomeConfigSkeleton from '@/app/admin/home-config/loading';
import FooterConfigSkeleton from '@/app/admin/footer-config/loading';
import EmailSkeleton from '@/app/admin/email/loading';
import PromotionsSkeleton from '@/app/admin/promotions/loading';
import NewsletterSkeleton from '@/app/admin/newsletter/loading';
import TranslationsSkeleton from '@/app/admin/translations/loading';

const pages = {
  Home,
  EnglishHome,
  Products,
  Detail,
  Categories,
  Deals,
  CartSkeleton,
  CartItemsSkeleton,
  Checkout: () => <CartSkeleton checkout />,
  NotificationsPageSkeleton,
  DashboardSkeleton,
  AnalyticsSkeleton,
  BannersSkeleton,
  AdminNotificationsSkeleton,
  SettingsSkeleton,
  OrdersPageSkeleton,
  OrderDetailSkeleton,
  ProductsPageSkeleton,
  UserManagementSkeleton,
  HomeConfigSkeleton,
  FooterConfigSkeleton,
  EmailSkeleton,
  PromotionsSkeleton,
  NewsletterSkeleton,
  TranslationsSkeleton,
};

it.each(Object.entries(pages))(
  '%s provides a single loading status without interactive placeholders',
  (_, Page) => {
    const { container } = render(<Page />);
    expect(screen.getByRole('status').textContent).toContain('正在加载');
    expect(
      container.querySelector('[aria-hidden="true"] .skeleton-wave'),
    ).not.toBeNull();
    expect(
      container.querySelector('button, a, input, select, [tabindex], main'),
    ).toBeNull();
  },
);

it('keeps the summary and shipping form out of the compact cart', () => {
  const { container, rerender } = render(<CartItemsSkeleton />);
  expect(container.querySelector('.container')).toBeNull();
  rerender(<CartSkeleton checkout />);
  expect(container.querySelector('.container')).not.toBeNull();
  expect(container.querySelector('.sm\\:grid-cols-2')).not.toBeNull();
});

it.each(['zh-CN', 'en-US', '[locale]'])(
  '%s isolates home loading and uses the corresponding catalog fallback',
  locale => {
    const routes = {
      '(home)': Home,
      products: Products,
      'products/[id]': Detail,
      categories: Categories,
      'categories/[id]': Products,
      deals: Deals,
    };
    for (const [path, expected] of Object.entries(routes)) {
      expect(
        jest.requireActual(`@/app/${locale}/${path}/loading`).default,
      ).toBe(expected);
    }
  },
);

it('reserves a compact controls row, a single category strip and a two-column mobile catalog', () => {
  const { container } = render(<Products />);
  expect(container.querySelector('.h-10.justify-between')?.children).toHaveLength(2);
  expect(container.querySelectorAll('.overflow-hidden.gap-2 > .rounded-full')).toHaveLength(14);
  expect(container.querySelector('.grid.grid-cols-2')).not.toBeNull();
});

it('distinguishes the cart page, the drawer and the shipping form', () => {
  const { container, rerender } = render(<CartSkeleton />);
  expect(container.querySelector('.size-24')).not.toBeNull();
  expect(
    container.querySelectorAll('.lg\\:grid-cols-3 > div:last-child > div'),
  ).toHaveLength(2);
  rerender(<CartItemsSkeleton />);
  expect(container.querySelector('.size-18')).not.toBeNull();
  rerender(<CartSkeleton checkout />);
  expect(container.querySelector('.max-w-4xl')).not.toBeNull();
});

it('reserves order queues only on the dashboard and search filters only on analytics', () => {
  const { container, rerender } = render(<DashboardSkeleton />);
  expect(container.querySelector('.sm\\:grid-cols-3')?.children).toHaveLength(
    3,
  );
  rerender(<AnalyticsSkeleton />);
  expect(container.querySelector('.sm\\:grid-cols-3')).toBeNull();
  expect(
    container.querySelectorAll('.space-y-3 > .flex.flex-wrap.gap-3 > .h-10'),
  ).toHaveLength(2);
});

it('reserves all four translation filters plus rescan at the wide container breakpoint', () => {
  const { container } = render(<TranslationsSkeleton />);
  expect(
    container.querySelector('[class*="@4xl:grid-cols-"]')?.children,
  ).toHaveLength(5);
});

it('keeps the saved shipping summary distinct from the new checkout form', () => {
  const { container } = render(<CartSkeleton checkout="resume" />);
  expect(container.querySelector('.max-w-4xl')).toBeNull();
  expect(container.querySelector('.lg\\:col-span-2 .h-11')).not.toBeNull();
});

it('reserves a capped preview with 80px images and a cart action in the toolbar', () => {
  const { container } = render(<CartItemsSkeleton preview />);
  expect(container.querySelector('.max-h-80 .size-20')).not.toBeNull();
  expect(container.querySelector('.h-10.rounded-full')).not.toBeNull();
});

it('keeps the product thumbnail column and the 45vh table body limit on phones', () => {
  const { container } = render(<ProductsPageSkeleton />);
  const table = container.querySelector('[class*="45vh"]');
  expect(table?.querySelector('.size-12:not(.hidden)')).toBeTruthy();
});

it.each([Home, Categories, Deals])(
  'aligns storefront loading content with the compact catalog width',
  Page => {
    const { container } = render(<Page />);
    expect(container.querySelector('.mx-auto.max-w-7xl.px-4')).toBeTruthy();
  },
);

it.each([Detail, CartSkeleton])(
  'keeps the full-bleed shop background outside the centered content',
  Page => {
    const { container } = render(<Page />);
    expect(
      container.querySelector('.min-h-screen.bg-gray-50 > .container'),
    ).toBeTruthy();
  },
);

it('shortens the category preview when stacked above the product search', () => {
  const { container } = render(<ProductsPageSkeleton />);
  const rows = container.querySelectorAll('[class~="max-lg:last:hidden"]');
  expect(rows).toHaveLength(3);
  expect(rows[0].parentElement?.classList.contains('gap-2')).toBe(true);
});
