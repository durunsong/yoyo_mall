import { render, screen } from '@testing-library/react';
import Home from '@/app/zh-CN/loading';
import EnglishHome from '@/app/en-US/loading';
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
