import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';

function Example({ value }: { value?: string }) {
  return (
    <Tabs defaultValue="a" value={value}>
      <TabsList>
        <TabsTrigger value="a">Login</TabsTrigger>
        <TabsTrigger value="b" disabled>
          Locked
        </TabsTrigger>
        <TabsTrigger value="c">Register</TabsTrigger>
      </TabsList>
      <TabsContent value="a">Email</TabsContent>
      <TabsContent value="c">First Name</TabsContent>
    </Tabs>
  );
}

const animate = jest.fn(() => ({ cancel: jest.fn() }));
const motion = {
  matches: false,
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
};
beforeEach(() => {
  motion.matches = false;
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => motion,
  });
  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    value: animate,
  });
  jest
    .spyOn(HTMLElement.prototype, 'offsetLeft', 'get')
    .mockImplementation(function (this: HTMLElement) {
      return this.textContent === 'Register' ? 180 : 4;
    });
  jest
    .spyOn(HTMLElement.prototype, 'offsetWidth', 'get')
    .mockImplementation(function (this: HTMLElement) {
      return this.textContent === 'Register' ? 120 : 80;
    });
  jest
    .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
    .mockImplementation(function (this: HTMLElement) {
      return this.textContent === 'First Name' ? 250 : 100;
    });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  Reflect.deleteProperty(window, 'matchMedia');
  Reflect.deleteProperty(HTMLElement.prototype, 'animate');
});

it('anchors on mount, then animates both the selected surface and panel for 400ms', async () => {
  render(<Example />);
  expect(animate).not.toHaveBeenCalled();
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Register' }), {
    button: 0,
  });
  await waitFor(() => expect(animate).toHaveBeenCalledTimes(3));
  const panel = screen.getByRole('tabpanel', { name: 'Register' });
  const indicator = screen
    .getByRole('tablist')
    .querySelector('[aria-hidden="true"]');
  expect(animate.mock.contexts).toEqual([indicator, panel, panel]);
  expect(animate).toHaveBeenCalledWith(
    [
      expect.objectContaining({
        opacity: 0,
        transform: 'translateX(10px)',
      }),
      expect.objectContaining({ opacity: 1 }),
    ],
    expect.objectContaining({ duration: 400 }),
  );
  expect(animate).toHaveBeenLastCalledWith(
    [
      expect.objectContaining({ height: '100px' }),
      expect.objectContaining({ height: '250px' }),
    ],
    expect.objectContaining({ duration: 400 }),
  );
  expect(animate).toHaveBeenNthCalledWith(
    1,
    expect.anything(),
    expect.objectContaining({ duration: 400 }),
  );
});

it('interrupts in place and follows externally controlled changes in both directions', async () => {
  const { rerender } = render(<Example value="a" />);
  rerender(<Example value="c" />);
  await waitFor(() => expect(animate).toHaveBeenCalledTimes(3));
  const first = animate.mock.results[0].value;
  rerender(<Example value="a" />);
  await waitFor(() => expect(first.cancel).toHaveBeenCalled());
  expect(animate).toHaveBeenCalledWith(
    [
      expect.objectContaining({ transform: 'translateX(-10px)' }),
      expect.objectContaining({ opacity: 1 }),
    ],
    expect.objectContaining({ duration: 400 }),
  );
  expect(screen.getByRole('tabpanel', { name: 'Login' }).textContent).toBe(
    'Email',
  );
});

it('respects reduced motion without disabling keyboard selection or skipped disabled tabs', async () => {
  motion.matches = true;
  render(<Example />);
  const login = screen.getByRole('tab', { name: 'Login' });
  fireEvent.keyDown(login, { key: 'End' });
  await waitFor(() =>
    expect(
      screen
        .getByRole('tab', { name: 'Register' })
        .getAttribute('aria-selected'),
    ).toBe('true'),
  );
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
  await waitFor(() => expect(document.activeElement).toBe(login));
  expect(animate).not.toHaveBeenCalled();
});

it('retargets the shared panel height when a pending filter resolves, without sliding again', async () => {
  function Orders({ value, busy }: { value: string; busy: boolean }) {
    return (
      <Tabs value={value}>
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="pending">Pending</TabsTrigger>
        </TabsList>
        <TabsContent value={value} aria-busy={busy}>
          {busy ? 'Loading' : 'First Name'}
        </TabsContent>
      </Tabs>
    );
  }
  const { rerender } = render(<Orders value="all" busy={false} />);
  rerender(<Orders value="pending" busy />);
  await waitFor(() => expect(animate).toHaveBeenCalledTimes(3));
  const fade = animate.mock.results[1].value;
  const resize = animate.mock.results[2].value;
  rerender(<Orders value="pending" busy={false} />);
  await waitFor(() => expect(animate).toHaveBeenCalledTimes(4));
  expect(fade.cancel).not.toHaveBeenCalled();
  expect(resize.cancel).toHaveBeenCalled();
  expect(animate.mock.contexts[3]).toBe(screen.getByRole('tabpanel'));
  expect(animate).toHaveBeenLastCalledWith(
    [
      expect.objectContaining({ height: '100px' }),
      expect.objectContaining({ height: '250px' }),
    ],
    expect.objectContaining({ duration: 400 }),
  );
});
