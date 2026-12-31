import { fireEvent, render, screen } from '@testing-library/react';
import { CatalogEditor } from './catalog-editor';
const mockRow = {
  resource: 'category:tea',
  field: 'name',
  context: '分类名称',
  key: 'key',
  original: '茶杯',
  candidate: 'Cup',
  text: 'Mug',
  published: true,
  revision: 'one',
  origin: 'machine',
  review: 'pending',
  locale: 'en-US',
};
jest.mock('../translations/workbench', () => ({
  useInventory: () => ({ result: { rows: [mockRow] }, reload: jest.fn() }),
}));
jest.mock('../translations/draft-actions', () => ({
  DraftActions: () => null,
}));
jest.mock('./memory-preview', () => ({ MemoryPreview: () => null }));
test('category shares inline editing: incoming candidates never replace focused local text', async () => {
  const prior = global.fetch;
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({
      languages: [{ code: 'en-US' }],
      revision: 'a',
      fields: [],
    }),
  })) as unknown as typeof fetch;
  try {
    const view = render(<CatalogEditor kind="category" id="tea" />);
    fireEvent.click(screen.getByRole('button', { name: '编辑译文' }));
    const input = await screen.findByRole('textbox', {
      name: '候选 · 分类名称 · en-US',
    });
    expect((input as HTMLTextAreaElement).value).toBe('Cup');
    input.focus();
    fireEvent.change(input, { target: { value: 'My cup' } });
    Object.assign(mockRow, { candidate: 'Late', revision: 'two' });
    view.rerender(<CatalogEditor kind="category" id="tea" />);
    expect(document.activeElement).toBe(input);
    expect((input as HTMLTextAreaElement).value).toBe('My cup');
    expect(
      (screen.getByLabelText('译文语言') as HTMLSelectElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '放弃候选改动' }));
    expect((input as HTMLTextAreaElement).value).toBe('Late');
  } finally {
    global.fetch = prior;
  }
});
