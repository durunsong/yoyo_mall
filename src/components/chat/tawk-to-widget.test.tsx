import { fireEvent, render, screen } from '@testing-library/react';
import { CustomerServiceButton } from './customer-service-button';
import { TawkToWidget } from './tawk-to-widget';

let mockPathname = '/support';
jest.mock('next/navigation', () => ({ usePathname: () => mockPathname }));

const scripts = () =>
  document.querySelectorAll('script[src^="https://embed.tawk.to/"]');
const openChat = () =>
  fireEvent.click(screen.getByRole('button', { name: '联系客服' }));

beforeEach(() => {
  mockPathname = '/support';
  jest.replaceProperty(process, 'env', {
    ...process.env,
    NEXT_PUBLIC_TAWK_WIDGET_ID: 'demo',
    NEXT_PUBLIC_TAWK_API_KEY: 'test',
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  scripts().forEach(script => script.remove());
  delete window.Tawk_API;
  delete window.Tawk_LoadStart;
});

function loadWidget() {
  const api = Object.assign(window.Tawk_API!, {
    maximize: jest.fn(),
    showWidget: jest.fn(),
    hideWidget: jest.fn(),
  });
  api.onLoad!();
  return api;
}

test('only a click opens chat, and minimizing hides the default launcher until the next click', () => {
  render(
    <>
      <TawkToWidget />
      <CustomerServiceButton />
    </>,
  );
  expect(scripts()).toHaveLength(0);
  openChat();
  openChat();
  expect(scripts()).toHaveLength(1);
  const api = loadWidget();
  expect(api.maximize).toHaveBeenCalledTimes(1);
  api.onChatMaximized!();
  api.onChatMinimized!();
  expect(api.hideWidget).toHaveBeenCalled();
  openChat();
  expect(api.maximize).toHaveBeenCalledTimes(2);
  expect(scripts()).toHaveLength(1);
});

test('a slow widget cannot open after navigation and can be reused on return', () => {
  const view = render(
    <>
      <TawkToWidget />
      <CustomerServiceButton />
    </>,
  );
  openChat();
  mockPathname = '/admin';
  view.rerender(<TawkToWidget />);
  const api = loadWidget();
  expect(api.maximize).not.toHaveBeenCalled();
  expect(api.hideWidget).toHaveBeenCalled();
  mockPathname = '/contact';
  view.rerender(
    <>
      <TawkToWidget />
      <CustomerServiceButton />
    </>,
  );
  openChat();
  expect(api.maximize).toHaveBeenCalledTimes(1);
  expect(scripts()).toHaveLength(1);
});

test('a failed script can be retried, and a hidden chat can be opened again', () => {
  render(
    <>
      <TawkToWidget />
      <CustomerServiceButton />
    </>,
  );
  openChat();
  fireEvent.error(scripts()[0]);
  expect(scripts()).toHaveLength(0);
  openChat();
  const api = loadWidget();
  api.onChatMaximized!();
  api.onChatHidden!();
  openChat();
  expect(api.maximize).toHaveBeenCalledTimes(2);
});
