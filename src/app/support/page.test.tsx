import { FooterConfigProvider } from '@/hooks/use-footer-config';
import { Footer } from '@/components/layout/footer';
import { fireEvent, render, screen } from '@testing-library/react';
import SupportPage from '@/app/support/page';
import { StoreInfoPage } from '@/components/content/store-info-page';
import { StorefrontContext } from '@/hooks/use-i18n';

test('support links to all five customer services without a template or example email', () => {
  render(<SupportPage />);
  for (const slug of ['shipping', 'returns', 'contact', 'privacy', 'terms']) {
    expect(document.querySelector(`a[href="/${slug}"]`)).not.toBeNull();
  }
  expect(document.body.textContent).not.toMatch(/正式内容|support@/);
  expect(document.body.textContent).toMatch(/配送|退换|联系|Shipping|Returns|Contact/);
});

test('a missing locale never substitutes a translated policy', async () => {
  const original = global.fetch;
  try {
    global.fetch = jest
      .fn()
      .mockResolvedValue({
        ok: true,
        json: async () => ({
          policies: { 'en-US': { returns: ['Reviewed steps'] } },
        }),
      });
    const view = render(<StoreInfoPage slug="returns" />, {
      wrapper: FooterConfigProvider,
    });
    expect(await screen.findByText('Reviewed steps')).toBeTruthy();
    view.rerender(
      <StorefrontContext.Provider value={{ locale: 'zh-CN', dictionaries: {} }}>
        <StoreInfoPage slug="returns" />
      </StorefrontContext.Provider>,
    );
    expect(await screen.findByText(/暂无中文/)).toBeTruthy();
    expect(screen.queryByText('Reviewed steps')).toBeNull();
  } finally {
    global.fetch = original;
  }
});

test('retry on the same contact page recovers without placeholder values', async () => {
  const original = global.fetch;
  try {
    global.fetch = jest
      .fn()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          contacts: [
            { id: 'one', type: 'email', value: 'test@example.invalid' },
          ],
        }),
      });
    render(<StoreInfoPage slug="contact" />, { wrapper: FooterConfigProvider });
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(
      (
        await screen.findByRole('link', { name: 'test@example.invalid' })
      ).getAttribute('href'),
    ).toBe('mailto:test@example.invalid');
  } finally {
    global.fetch = original;
  }
});

test('contact and footer share one read and recover together', async () => {
  const original = global.fetch;
  try {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValue({
        ok: true,
        json: async () => ({
          sections: [],
          socials: [],
          contacts: [
            { id: 'one', type: 'email', value: 'test@example.invalid' },
          ],
        }),
      });
    render(
      <>
        <StoreInfoPage slug="contact" />
        <Footer />
      </>,
      { wrapper: FooterConfigProvider },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByText('test@example.invalid')).toHaveLength(2);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  } finally {
    global.fetch = original;
  }
});

test('old bilingual footer labels are shared by the help page and service navigation', async () => {
  const original = global.fetch;
  try {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        sections: [
          {
            links: [
              {
                href: '/help',
                name: 'Help',
                nameEn: 'Buying guide',
                nameZh: '购物指南',
              },
              { href: '/returns', name: 'Returns', nameEn: 'Send it back' },
            ],
          },
        ],
      }),
    });
    render(<StoreInfoPage slug="help" />, { wrapper: FooterConfigProvider });
    expect(
      await screen.findByRole('heading', { name: 'Buying guide' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Send it back' }).getAttribute('href'),
    ).toBe('/returns');
  } finally {
    global.fetch = original;
  }
});
