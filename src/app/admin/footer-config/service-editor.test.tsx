import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ServiceEditor } from './service-editor';

it('服务审批只切换内容语言，保存英文草稿时沿用对应版本和未修改的段落', async () => {
  const original = global.fetch;
  const request = jest.fn().mockImplementation(async (url: string) => ({
    ok: true,
    json: async () => ({
      revision: url.includes('locale=en-US') ? 7 : 3,
      paragraphs: url.includes('locale=en-US')
        ? ['Terms', 'Contact us']
        : ['退换须知', '联系我们'],
      published: [],
      languages: ['ja-JP'],
      outdated: false,
    }),
  }));
  global.fetch = request;
  const refresh = jest.fn();
  try {
    render(<ServiceEditor refresh={refresh} />);
    await screen.findByDisplayValue('退换须知');
    expect(screen.getByRole('option', { name: 'ja-JP' })).toBeTruthy();
    expect(screen.queryByLabelText('编辑器界面语言')).toBeNull();
    fireEvent.change(screen.getByLabelText('内容语言'), {
      target: { value: 'en-US' },
    });
    await screen.findByDisplayValue('Terms');
    fireEvent.change(screen.getByLabelText('退换条件'), {
      target: { value: 'New terms' },
    });
    fireEvent.click(screen.getByRole('button', { name: '保存待审稿' }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    const save = request.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(save?.[1]?.body))).toEqual({
      action: 'save',
      locale: 'en-US',
      slug: 'returns',
      revision: 7,
      paragraphs: ['New terms', 'Contact us'],
    });
  } finally {
    global.fetch = original;
  }
});
