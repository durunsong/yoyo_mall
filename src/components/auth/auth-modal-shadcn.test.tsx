import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StorefrontContext } from '@/hooks/use-i18n';
import auth from '../../../public/locales/zh-CN/auth.json';
import { AuthModalShadcn } from './auth-modal-shadcn';

jest.mock('next-auth/react', () => ({ signIn: jest.fn() }));
const original = global.fetch;
const list = [
  { title: '服务条款', body: '条款正文' },
  { title: '隐私政策', body: '<article><h2>隐私正文</h2></article>' },
];
const modal = (open = true) => (
  <StorefrontContext.Provider
    value={{ locale: 'zh-CN', dictionaries: { auth } }}
  >
    <AuthModalShadcn open={open} defaultTab="register" onClose={jest.fn()} />
  </StorefrontContext.Provider>
);
afterEach(() => {
  global.fetch = original;
});

it('opens each agreement independently, preserves entered fields and requires fresh consent', async () => {
  const request = jest
    .fn()
    .mockResolvedValue({ ok: true, json: async () => list });
  global.fetch = request;
  const view = render(modal());
  const box = await screen.findByRole('checkbox');
  const name = screen.getByLabelText('名字');
  fireEvent.change(name, { target: { value: '购物者' } });
  fireEvent.click(screen.getByRole('button', { name: '隐私政策' }));
  expect(await screen.findByRole('heading', { name: '隐私正文' })).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByText('隐私正文')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: '服务条款' }));
  await screen.findByText('条款正文');
  fireEvent.keyDown(document, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByText('条款正文')).toBeNull());
  expect(screen.getByDisplayValue('购物者')).toBe(name);
  expect(box.getAttribute('aria-checked')).toBe('false');
  fireEvent.click(screen.getByRole('button', { name: '注册' }));
  await screen.findByText('请阅读并同意服务条款和隐私政策');
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(box);
  expect(box.getAttribute('aria-checked')).toBe('true');
  view.rerender(modal(false));
  view.rerender(modal());
  expect(
    (await screen.findByRole('checkbox')).getAttribute('aria-checked'),
  ).toBe('false');
});

it('blocks registration on failure and retries before enabling consent', async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: true, json: async () => list });
  render(modal());
  const retry = await screen.findByRole('button', { name: '重试' });
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: '注册' }).disabled,
  ).toBe(true);
  fireEvent.click(retry);
  await screen.findByRole('button', { name: '服务条款' });
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: '注册' }).disabled,
  ).toBe(false);
});

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
