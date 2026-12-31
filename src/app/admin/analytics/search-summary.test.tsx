import { fireEvent, render, screen } from '@testing-library/react';
import { summarizeSearch } from '@/lib/products/search-outcomes';
import { SearchSummary } from './search-summary';

jest.mock('@/hooks/use-i18n', () => ({ useI18n: () => ({ locale: 'zh-CN' }) }));

it('keeps unavailable analytics distinct from an empty period', () => {
  const { rerender } = render(<SearchSummary report={null} />);
  expect(screen.getByText('搜索统计未启用或暂不可用')).toBeTruthy();
  rerender(<SearchSummary report={summarizeSearch([])} />);
  expect(screen.getByText('区间内暂无搜索记录')).toBeTruthy();
  expect(screen.queryByRole('button', { name: '清空筛选' })).toBeNull();
});

it('keeps zero-hit searches visible and restores them after an empty filter', () => {
  render(
    <SearchSummary
      report={summarizeSearch([
        {
          key: '1',
          market: 'US',
          locale: 'en-US',
          term: 'scarf',
          hits: 0,
          clicks: 0,
        },
      ])}
    />,
  );
  expect(screen.getByText('scarf')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('搜索语言'), {
    target: { value: 'zh-CN' },
  });
  expect(screen.getByText('没有符合条件的搜索记录')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '清空筛选' }));
  expect(screen.getByText('scarf')).toBeTruthy();
});
