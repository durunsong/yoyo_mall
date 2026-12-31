import { fireEvent, render, screen } from '@testing-library/react';
import { CampaignFields } from './campaign-editor';

it('keeps the translated draft bound to the selected language panel', () => {
  const onChange = jest.fn();
  render(
    <CampaignFields
      keys={['title']}
      original={{}}
      fallback="zh-CN"
      translations={{ 'zh-CN': { title: '原文' }, 'en-US': { title: 'Draft' } }}
      onChange={onChange}
    />,
  );
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'English' }), {
    button: 0,
  });
  expect(
    screen.getByRole('tabpanel', { name: 'English' }).textContent,
  ).toContain('Draft');
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: 'Edited' },
  });
  expect(onChange).toHaveBeenCalledWith({
    'zh-CN': { title: '原文' },
    'en-US': { title: 'Edited' },
  });
});
