import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import FooterConfigPage from './page';

jest.mock('./store-page-editor', () => ({
  StorePageEditor: () => <input aria-label="正文" />,
}));
jest.mock('./service-editor', () => ({
  ServiceEditor: () => null,
  VerifyContact: () => null,
}));

it('keeps independent drafts mounted while retrying footer data', async () => {
  const original = global.fetch;
  let retry = false;
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ contacts: [], sections: [], socials: [], blockers: retry ? [] : undefined }),
  })) as jest.Mock;
  try {
    render(<FooterConfigPage />);
    const editor = await screen.findByLabelText('正文');
    fireEvent.change(editor, { target: { value: '草稿' } });
    retry = true;
    fireEvent.click(screen.getByText('资料读取失败，重新核对'));
    expect(editor.isConnected).toBe(true);
    await screen.findByText(/必要资料齐全/);
    expect(screen.getByDisplayValue('草稿')).toBe(editor);
  } finally {
    global.fetch = original;
  }
});
