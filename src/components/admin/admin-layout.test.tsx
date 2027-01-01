import {
  act,
  waitFor,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { AdminLayout } from './admin-layout';
import { StorefrontContext, useStaticTranslations } from '@/hooks/use-i18n';
import { AdminReadError } from './read-error';
import { PaginationControls } from '@/components/ui/pagination-controls';
import AdminEmailPage from '@/app/admin/email/page';
import NewsletterAdminPage from '@/app/admin/newsletter/page';
import UsersPage from '@/app/admin/users/page';

const mockRefresh = jest.fn();
let mockPath = '/admin/orders/42';
let mockQuery = '';
afterEach(() => {
  mockPath = '/admin/orders/42';
  mockQuery = '';
  mockRefresh.mockClear();
});

jest.mock('next-auth/react', () => ({ useSession: () => ({ data: null }) }));
jest.mock('next/navigation', () => ({
  usePathname: () => mockPath,
  useSearchParams: () => new URLSearchParams(mockQuery),
  useRouter: () => ({ push: jest.fn(), refresh: mockRefresh }),
}));
jest.mock('@/app/admin/translations/workbench', () => ({
  Workbench: () => null,
}));
jest.mock('./admin-notifications', () => ({ AdminNotifications: () => null }));

test('商城只发布英文时，后台导航、错误提示与分页仍是中文，商城偏好不变', () => {
  function StoreLabel() {
    const { t } = useStaticTranslations();
    return <span>{t('close')}</span>;
  }
  render(
    <StorefrontContext.Provider
      value={{
        locale: 'en-US',
        available: ['en-US'],
        dictionaries: { common: { close: 'Close' } },
      }}
    >
      <AdminLayout role="ADMIN">
        <AdminReadError title={['读取失败', 'Read failed']} retry={jest.fn()} />
        <PaginationControls
          currentPage={1}
          totalPages={2}
          onPageChange={jest.fn()}
        />
      </AdminLayout>
      <StoreLabel />
    </StorefrontContext.Provider>,
  );
  expect(
    screen
      .getByRole('navigation', { name: '后台导航' })
      .closest('[lang]')
      ?.getAttribute('lang'),
  ).toBe('zh-CN');
  expect(screen.getByRole('textbox', { name: '后台搜索' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '重新加载' })).toBeTruthy();
  expect(screen.getByRole('link', { name: '页脚配置' })).toBeTruthy();
  expect(screen.getByText('下一页')).toBeTruthy();
  expect(screen.getByText('Close')).toBeTruthy();
});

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

test('内容全屏隐藏顶栏与侧栏，按 Esc 或点击恢复后保留折叠状态与编辑内容', () => {
  render(
    <AdminLayout role="ADMIN">
      <input aria-label="草稿" />
    </AdminLayout>,
  );
  const header = screen.getByRole('banner');
  const main = screen.getByRole('main');
  const draft = screen.getByLabelText('草稿');
  fireEvent.change(draft, { target: { value: '保留' } });
  fireEvent.click(screen.getByRole('button', { name: '折叠侧栏' }));
  const expand = screen.getByRole('button', { name: '内容区全屏' });
  fireEvent.click(expand);
  expect(screen.queryByRole('banner')).toBeNull();
  expect(screen.queryByRole('navigation', { name: '后台导航' })).toBeNull();
  expect(screen.getByRole('navigation', { name: '面包屑' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '退出全屏' })).toBe(expand);
  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  dialog.dataset.state = 'open';
  document.body.append(dialog);
  fireEvent.keyDown(document, { key: 'Escape' });
  dialog.remove();
  expect(screen.queryByRole('banner')).toBeNull();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.getByRole('banner')).toBe(header);
  expect(screen.getByRole('button', { name: '展开侧栏' })).toBeTruthy();
  fireEvent.click(expand);
  fireEvent.click(screen.getByRole('button', { name: '退出全屏' }));
  expect(screen.getByRole('main')).toBe(main);
  expect(screen.getByDisplayValue('保留')).toBe(draft);
});

test('刷新当前筛选并等待响应正文，期间不允许重复刷新', async () => {
  mockPath = '/admin/users';
  const original = global.fetch;
  const data = (total: number) => ({
    success: true,
    data: { users: [], pagination: { page: 1, limit: 20, total } },
  });
  let finish!: (value: ReturnType<typeof data>) => void;
  const body = new Promise<ReturnType<typeof data>>(resolve => {
    finish = resolve;
  });
  const fetch = jest
    .fn()
    .mockResolvedValue({ ok: true, json: async () => data(1) });
  global.fetch = fetch;
  try {
    render(
      <AdminLayout role="ADMIN">
        <UsersPage />
      </AdminLayout>,
    );
    const search = await screen.findByPlaceholderText(/搜索用户/);
    fireEvent.change(search, { target: { value: 'abc' } });
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    fetch.mockResolvedValueOnce({ ok: true, json: () => body });
    const refresh = screen.getByRole('button', { name: '刷新当前页' });
    act(() => {
      refresh.click();
      refresh.click();
    });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    expect(fetch.mock.calls[2][0]).toContain('search=abc');
    expect(refresh.getAttribute('aria-busy')).toBe('true');
    expect(
      refresh
        .querySelector('svg')
        ?.classList.contains('motion-safe:animate-spin'),
    ).toBe(true);
    await act(async () => finish(data(27)));
    await waitFor(() => expect(refresh.hasAttribute('disabled')).toBe(false));
    expect(screen.getByDisplayValue('abc')).toBe(search);
    expect(screen.getAllByText('27').length).toBeGreaterThan(0);
  } finally {
    global.fetch = original;
  }
});

test('页面多个读取中一个提前失败时等待其余请求，之后可以再次刷新', async () => {
  mockPath = '/admin/newsletter';
  const original = global.fetch;
  const response = (body: unknown) => ({ ok: true, json: async () => body });
  let finish!: (value: ReturnType<typeof response>) => void;
  const slow = new Promise<ReturnType<typeof response>>(resolve => {
    finish = resolve;
  });
  const stats = { total: 0, active: 0, pending: 0, unsubscribed: 0 };
  const subscribers = response({
    success: true,
    data: { subscribers: [], stats },
  });
  let manual = false;
  const fetch = jest.fn(async (url: string) =>
    url.includes('/subscribers')
      ? manual
        ? slow
        : subscribers
      : manual
        ? { ok: false }
        : response({ countries: [] }),
  );
  global.fetch = fetch as jest.Mock;
  try {
    render(
      <AdminLayout role="ADMIN">
        <NewsletterAdminPage />
      </AdminLayout>,
    );
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const refresh = screen.getByRole('button', { name: '刷新当前页' });
    manual = true;
    fireEvent.click(refresh);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(4));
    expect(refresh.hasAttribute('disabled')).toBe(true);
    await act(async () => finish(subscribers));
    await waitFor(() => expect(refresh.hasAttribute('disabled')).toBe(false));
    manual = false;
    fireEvent.click(refresh);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(6));
    await waitFor(() => expect(refresh.hasAttribute('disabled')).toBe(false));
  } finally {
    global.fetch = original;
  }
});

test('服务端页面刷新只执行一次，切走再返回不会复用上次的等待状态', async () => {
  mockPath = '/admin/promotions';
  let finish!: () => void;
  const response = new Promise<void>(resolve => {
    finish = resolve;
  });
  const Updated = lazy(async () => {
    await response;
    return { default: () => <p>已更新</p> };
  });
  function Route() {
    const [updated, setUpdated] = useState(false);
    useEffect(() => {
      mockRefresh.mockImplementationOnce(() => setUpdated(true));
    }, []);
    return (
      <AdminLayout role="ADMIN">
        <Suspense fallback="加载中">
          {updated ? <Updated /> : mockPath}
        </Suspense>
      </AdminLayout>
    );
  }
  const { rerender } = render(<Route />);
  const refresh = screen.getByRole('button', { name: '刷新当前页' });
  await act(async () => {
    fireEvent.click(refresh);
  });
  expect(refresh.getAttribute('aria-busy')).toBe('true');
  await act(async () => finish());
  expect(screen.getByText('已更新')).toBeTruthy();
  await waitFor(() => expect(refresh.getAttribute('aria-busy')).toBe('false'));
  expect(mockRefresh).toHaveBeenCalledTimes(1);
  mockPath = '/admin/users';
  rerender(<Route />);
  mockPath = '/admin/promotions';
  rerender(<Route />);
  expect(refresh.getAttribute('aria-busy')).toBe('false');
});

test('取消配置刷新不会重读或覆盖输入', () => {
  mockPath = '/admin/home-config';
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    render(
      <AdminLayout role="ADMIN">
        <input defaultValue="编辑中" />
      </AdminLayout>,
    );
    fireEvent.click(screen.getByRole('button', { name: '刷新当前页' }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('编辑中')).toBeTruthy();
  } finally {
    confirm.mockRestore();
  }
});

test('邮件页一个接口网络失败后仍等待另一个完成', async () => {
  mockPath = '/admin/email';
  const original = global.fetch;
  let finish!: () => void;
  const pending = new Promise<void>(resolve => {
    finish = resolve;
  });
  const fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: false })
    .mockRejectedValueOnce(new Error('offline'))
    .mockReturnValueOnce(pending.then(() => ({ ok: false })));
  global.fetch = fetch;
  try {
    render(
      <AdminLayout role="ADMIN">
        <AdminEmailPage />
      </AdminLayout>,
    );
    await screen.findByRole('alert');
    const refresh = screen.getByRole('button', { name: '刷新当前页' });
    await act(async () => fireEvent.click(refresh));
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(refresh.hasAttribute('disabled')).toBe(true);
    await act(async () => finish());
    await waitFor(() => expect(refresh.hasAttribute('disabled')).toBe(false));
  } finally {
    global.fetch = original;
  }
});

test('同一路径切换查询对象后不等待上一个对象的慢响应', async () => {
  mockPath = '/admin/users';
  mockQuery = 'id=A';
  const original = global.fetch;
  const response = {
    ok: true,
    json: async () => ({
      success: true,
      data: { users: [], pagination: { page: 1, limit: 20, total: 0 } },
    }),
  };
  let finish!: () => void;
  const slow = new Promise<void>(resolve => {
    finish = resolve;
  });
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce(response)
    .mockReturnValueOnce(slow.then(() => response))
    .mockResolvedValue(response);
  try {
    const page = () => (
      <AdminLayout role="ADMIN">
        <UsersPage />
      </AdminLayout>
    );
    const { rerender } = render(page());
    await screen.findByPlaceholderText(/搜索用户/);
    const refresh = screen.getByRole('button', { name: '刷新当前页' });
    fireEvent.click(refresh);
    expect(refresh).toHaveProperty('disabled', true);
    mockQuery = 'id=B';
    rerender(page());
    await screen.findByPlaceholderText(/搜索用户/);
    expect(refresh).toHaveProperty('disabled', false);
    await act(async () => finish());
    expect(refresh).toHaveProperty('disabled', false);
  } finally {
    global.fetch = original;
  }
});
