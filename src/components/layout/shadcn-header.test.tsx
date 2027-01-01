import { createElement } from 'react';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { StorefrontContext } from '@/hooks/use-i18n';
import common from '../../../public/locales/zh-CN/common.json';
import navigation from '../../../public/locales/zh-CN/navigation.json';

let mockSession: {
  data: { user: { name: string; role: string } } | null;
  status: 'loading' | 'authenticated' | 'unauthenticated';
} = { data: null, status: 'unauthenticated' };

let mockPathname = '/zh-CN';
const mockOpenModal = jest.fn();

jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('next/image', () => ({
  __esModule: true,
  default: ({ alt }: { alt?: string }) =>
    createElement('img', { alt: alt ?? '' }),
}));
jest.mock('next/link', () => ({
  __esModule: true,
  default: (props: React.ComponentProps<'a'> & { prefetch?: boolean }) =>
    createElement('a', { ...props, prefetch: undefined }),
}));
jest.mock('next-auth/react', () => ({
  useSession: () => mockSession,
  signOut: jest.fn(),
}));
jest.mock('@/hooks/use-auth-modal', () => ({
  useAuthModal: () => ({
    isOpen: false,
    defaultTab: 'login',
    openModal: mockOpenModal,
    closeModal: jest.fn(),
  }),
}));
jest.mock('@/hooks/use-footer-config', () => ({
  useServiceNavigation: () => ({
    pages: [],
    label: (_href: string, label: string) => label,
    title: (key: string) => key,
  }),
}));
jest.mock('@/components/auth/auth-modal-shadcn', () => ({
  AuthModalShadcn: () => null,
}));
jest.mock('@/components/products/product-search', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/layout/shopping-preference-button', () => ({
  ShoppingPreferenceButton: () => null,
}));
jest.mock('@/components/ui/language-switcher', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/layout/user-notifications', () => ({
  UserNotifications: () => null,
}));
jest.mock('@/components/layout/announcement-bar', () => ({
  AnnouncementBar: () => null,
}));
jest.mock('@/components/chat/tawk-to-widget', () => ({
  TawkToAPI: { maximize: jest.fn() },
}));

import { ShadcnHeader } from './shadcn-header';

function mount() {
  return render(
    <StorefrontContext.Provider
      value={{ locale: 'zh-CN', dictionaries: { common, navigation } }}
    >
      <ShadcnHeader />
    </StorefrontContext.Provider>,
  );
}

describe('ShadcnHeader account state', () => {
  it('does not present the storefront as signed out while the session is still loading', () => {
    mockSession = { data: null, status: 'loading' };
    mount();
    expect(screen.queryByText('登录')).toBeNull();
  });

  it('shows the signed-in account name from the session', () => {
    mockSession = {
      data: { user: { name: '系统管理员', role: 'SUPER_ADMIN' } },
      status: 'authenticated',
    };
    mount();
    expect(screen.getByRole('button', { name: /系统管理员/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '登录' })).toBeNull();
  });
});

describe('mobile shopping navigation', () => {
  it('links to localized destinations, indicates the active section and preserves guest login', () => {
    mockSession = { data: null, status: 'unauthenticated' };
    mockPathname = '/zh-CN/products';
    mount();
    const nav = within(
      screen.getByRole('navigation', { name: navigation.menu }),
    );
    expect(
      nav.getByRole('link', { name: navigation.home }).getAttribute('href'),
    ).toBe('/zh-CN');
    expect(
      nav
        .getByRole('link', { name: navigation.products })
        .getAttribute('aria-current'),
    ).toBe('page');
    expect(
      nav
        .getByRole('link', { name: navigation.categories })
        .getAttribute('href'),
    ).toBe('/zh-CN/categories');
    expect(
      nav.getByRole('link', { name: navigation.deals }).getAttribute('href'),
    ).toBe('/zh-CN/deals');
    fireEvent.click(nav.getByRole('button', { name: navigation.wishlist }));
    expect(mockOpenModal).toHaveBeenCalledWith('login');
  });

  it.each(['/zh-CN/products/bag', '/cart', '/checkout'])(
    'keeps purchase controls clear on %s',
    path => {
      mockPathname = path;
      mount();
      expect(
        screen.queryByRole('navigation', { name: navigation.menu }),
      ).toBeNull();
      expect(document.getElementById('header-wishlist-target')).toBeTruthy();
    },
  );
});
