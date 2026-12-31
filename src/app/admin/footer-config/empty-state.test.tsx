import { fireEvent, render, screen } from '@testing-library/react';
import FooterConfigPage from './page';

jest.mock('./store-page-editor', () => ({
  StorePageEditor: () => <input aria-label="页面草稿" />,
}));
jest.mock('./service-editor', () => ({
  ServiceEditor: () => null,
  VerifyContact: () => null,
}));

it('limits a failed section request to its tab and retries without losing other editors', async () => {
  const original = global.fetch;
  let failed = true;
  global.fetch = jest.fn(async (url: string) => ({
    ok: !(url.endsWith('sections') && failed),
    json: async () => ({
      sections: [],
      contacts: [],
      socials: [],
      blockers: [],
    }),
  })) as unknown as typeof fetch;
  try {
    render(<FooterConfigPage />);
    await screen.findByText('页脚区块加载失败');
    const editor = screen.getByLabelText('页面草稿');
    expect(screen.queryByText('暂无页脚区块')).toBeNull();
    failed = false;
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    await screen.findByText('暂无页脚区块');
    expect(screen.getByLabelText('页面草稿')).toBe(editor);
  } finally {
    global.fetch = original;
  }
});

it('does not interpret a malformed response as an empty section list', async () => {
  const original = global.fetch;
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({
      success: true,
      contacts: [],
      socials: [],
      blockers: [],
    }),
  })) as jest.Mock;
  try {
    render(<FooterConfigPage />);
    await screen.findByLabelText('页面草稿');
    expect(screen.queryByText('暂无页脚区块')).toBeNull();
    expect(screen.getByText('页脚区块加载失败')).not.toBeNull();
  } finally {
    global.fetch = original;
  }
});
