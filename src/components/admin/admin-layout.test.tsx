import {
  act,
  waitFor,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { AdminLayout } from './admin-layout';

jest.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }));
jest.mock('next/navigation', () => ({
  usePathname: () => '/admin/orders/42',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('@/hooks/use-i18n', () => ({ useI18n: () => ({ locale: 'zh-CN' }) }));
jest.mock('@/app/admin/translations/workbench', () => ({
  Workbench: () => null,
}));
jest.mock('./admin-notifications', () => ({ AdminNotifications: () => null }));

test('折叠后仍能访问当前订单与分组子菜单，展开时保留原来的分组状态', async () => {
  render(<AdminLayout role="ADMIN">订单详情</AdminLayout>);
  const nav = within(screen.getByRole('navigation', { name: '后台导航' }));
  fireEvent.click(nav.getByRole('button', { name: '商品' }));
  fireEvent.click(screen.getByRole('button', { name: '折叠侧栏' }));
  expect(
    nav
      .getByRole('link', { name: '订单管理', current: 'page' })
      .getAttribute('href'),
  ).toBe('/admin/orders');
  fireEvent.keyDown(nav.getByRole('button', { name: '营销' }), {
    key: 'Enter',
  });
  const email = await screen.findByRole('menuitem', { name: '邮件订阅' });
  expect(email.getAttribute('href')).toBe('/admin/newsletter');
  const first = screen.getByRole('menuitem', { name: '营销中心' });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: 'ArrowDown' });
  expect(document.activeElement).toBe(email);
  fireEvent.keyDown(email, { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: '展开侧栏' }));
  expect(
    nav.getByRole('button', { name: '商品' }).getAttribute('aria-expanded'),
  ).toBe('false');
});

test('折叠分组只显示主图标，悬停可进入右侧菜单，离开后关闭', async () => {
  render(<AdminLayout role="ADMIN">订单详情</AdminLayout>);
  fireEvent.click(screen.getByRole('button', { name: '折叠侧栏' }));
  const marketing = screen.getByRole('button', { name: '营销' });
  fireEvent.mouseEnter(marketing);
  const menu = await screen.findByRole('menu', { name: '营销' });
  expect(marketing.querySelectorAll('svg')).toHaveLength(1);
  fireEvent.mouseLeave(marketing);
  fireEvent.mouseEnter(menu);
  expect(within(menu).getByRole('menuitem', { name: '营销中心' })).toBeTruthy();
  fireEvent.mouseLeave(menu);
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
});

test('悬停不抢搜索焦点，点击预览可固定菜单，再点一次关闭', async () => {
  render(<AdminLayout role="ADMIN">订单详情</AdminLayout>);
  fireEvent.click(screen.getByRole('button', { name: '折叠侧栏' }));
  const input = screen.getByRole('textbox', { name: '后台搜索' });
  const trigger = screen.getByRole('button', { name: '店铺装修' });
  input.focus();
  fireEvent.mouseEnter(trigger);
  await screen.findByRole('menu', { name: '店铺装修' });
  expect(document.activeElement).toBe(input);
  fireEvent.click(trigger);
  fireEvent.mouseLeave(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(trigger);
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
});

test('搜索请求返回时不重开已关闭的浮层，重新聚焦可查看并清空结果', async () => {
  const original = global.fetch;
  let finish!: (response: Response) => void;
  const request = new Promise<Response>(resolve => {
    finish = resolve;
  });
  global.fetch = jest.fn().mockReturnValue(request);
  try {
    render(<AdminLayout role="ADMIN">订单详情</AdminLayout>);
    const input = screen.getByRole('textbox', { name: '后台搜索' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '15' } });
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    fireEvent.mouseDown(screen.getByRole('main'));
    await act(async () =>
      finish({
        json: async () => ({
          success: true,
          results: [
            {
              id: '1',
              type: 'product',
              title: '手机 15',
              subtitle: 'SKU: A15',
              url: '/admin/products?id=1',
            },
          ],
        }),
      } as Response),
    );
    expect(screen.queryByText('手机 15')).toBeNull();
    fireEvent.focus(input);
    expect(screen.getByText('SKU: A15')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '清空输入' }));
    expect(screen.queryByText('手机 15')).toBeNull();
    expect((input as HTMLInputElement).value).toBe('');
  } finally {
    global.fetch = original;
  }
});

describe('管理端一键回顶', () => {
  beforeEach(() => {
    jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
    jest
      .spyOn(document.documentElement, 'scrollHeight', 'get')
      .mockReturnValue(window.innerHeight + 1000);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    Reflect.deleteProperty(window, 'ResizeObserver');
    Reflect.deleteProperty(window, 'matchMedia');
  });

  test('只随页面滚动，超过 300px 显示，回顶时把焦点交还主内容', () => {
    render(<AdminLayout role="ADMIN">订单详情</AdminLayout>);
    const button = () => screen.queryByRole('button', { name: '返回顶部' });
    const nav = screen.getByRole('navigation', { name: '后台导航' });
    fireEvent.scroll(nav, { target: { scrollTop: 460 } });
    expect(button()).toBeNull();
    jest.replaceProperty(window, 'scrollY', 300);
    fireEvent.scroll(window);
    expect(button()).toBeNull();
    jest.replaceProperty(window, 'scrollY', 301);
    fireEvent.scroll(window);
    const action = screen.getByRole('button', { name: '返回顶部' });
    action.focus();
    fireEvent.click(action);
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 0,
      behavior: 'smooth',
    });
    expect(document.activeElement).toBe(screen.getByRole('main'));
    expect(nav.scrollTop).toBe(460);
    jest.replaceProperty(window, 'scrollY', 0);
    fireEvent.scroll(window);
    expect(button()).toBeNull();
  });

  test('恢复滚动位置后同步进度，内容和窗口变化时重新计算，卸载时停止观察', () => {
    const height = jest.spyOn(document.documentElement, 'scrollHeight', 'get');
    let resize!: () => void;
    const disconnect = jest.fn();
    window.ResizeObserver = jest.fn().mockImplementation(callback => {
      resize = callback;
      return { observe: jest.fn(), disconnect };
    });
    jest.replaceProperty(window, 'scrollY', 500);
    const { unmount } = render(
      <AdminLayout role="ADMIN">订单详情</AdminLayout>,
    );
    const progress = () =>
      screen
        .getByRole('button', { name: '返回顶部' })
        .querySelector('[stroke-dasharray]')
        ?.getAttribute('stroke-dashoffset');
    expect(progress()).toBe('50');
    height.mockReturnValue(window.innerHeight + 2000);
    act(() => resize());
    expect(progress()).toBe('75');
    height.mockReturnValue(window.innerHeight + 480);
    fireEvent.resize(window);
    expect(progress()).toBe('0');
    height.mockReturnValue(window.innerHeight);
    act(() => resize());
    expect(screen.queryByRole('button', { name: '返回顶部' })).toBeNull();
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  test('用户要求减少动画时立即回到顶部', () => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: true });
    jest.replaceProperty(window, 'scrollY', 500);
    render(<AdminLayout role="ADMIN">订单详情</AdminLayout>);
    fireEvent.click(screen.getByRole('button', { name: '返回顶部' }));
    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 0,
      behavior: 'instant',
    });
  });
});
