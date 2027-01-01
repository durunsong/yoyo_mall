import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ServiceEditor } from './service-editor';

jest.mock('./import-agreement', () => ({
  importAgreement: async (file: File) => {
    if (file.name === 'broken.pdf') throw Error('Invalid file');
    return '<article><p>Converted</p></article>';
  },
}));

it.each(['terms', 'privacy'])(
  'previews and saves one %s document, keeping it on failed replacement',
  async slug => {
    const original = global.fetch;
    const request = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        revision: 0,
        languages: [],
        paragraphs: ['旧正文'],
        published: ['旧正文'],
      }),
    });
    global.fetch = request;
    try {
      const { container } = render(<ServiceEditor refresh={jest.fn()} />);
      expect(screen.queryByRole('option', { name: '注册补充协议' })).toBeNull();
      fireEvent.change(screen.getByLabelText('服务页面'), {
        target: { value: slug },
      });
      await screen.findByText('导入文档');
      const input =
        container.querySelector<HTMLInputElement>('input[type=file]')!;
      expect(input.multiple).toBe(false);
      const select = (name: string) =>
        fireEvent.change(input, {
          target: { files: [new File(['example'], name)] },
        });
      select('policy.docx');
      await screen.findByText('更换文档');
      select('broken.pdf');
      await screen.findByRole('alert');
      fireEvent.click(screen.getByText('预览'));
      expect(screen.getByRole('dialog').textContent).toContain('Converted');
      fireEvent.keyDown(document, { key: 'Escape' });
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      fireEvent.click(screen.getByText('保存待审稿'));
      await waitFor(() =>
        expect(
          request.mock.calls.some(([, init]) => init?.method === 'PUT'),
        ).toBe(true),
      );
      const save = request.mock.calls.find(
        ([, init]) => init?.method === 'PUT',
      );
      expect(JSON.parse(save![1].body)).toEqual({
        action: 'save',
        slug,
        locale: 'zh-CN',
        revision: 0,
        paragraphs: ['<article><p>Converted</p></article>'],
      });
    } finally {
      global.fetch = original;
    }
  },
);
