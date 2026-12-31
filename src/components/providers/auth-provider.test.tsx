jest.mock('next-auth/react', () => ({
  SessionProvider: ({
    children,
    session,
  }: {
    children: React.ReactNode;
    session?: { user?: { name?: string } } | null;
  }) => (
    <div data-auth-session={session?.user?.name ?? (session === null ? 'signed-out' : 'missing')}>
      {children}
    </div>
  ),
  SessionContext: {
    Provider: ({ children }: { children: React.ReactNode }) => (
      <div data-auth-session="disabled">{children}</div>
    ),
  },
}));

import { render, screen } from '@testing-library/react';
import { AuthProvider } from '@/components/providers/auth-provider';

describe('AuthProvider', () => {
  it('keeps the session context without fetching when auth is not configured', () => {
    render(
      <AuthProvider authEnabled={false}>
        <span>storefront</span>
      </AuthProvider>,
    );

    expect(screen.getByText('storefront')).toBeTruthy();
    expect(screen.getByText('storefront').parentElement?.getAttribute('data-auth-session')).toBe(
      'disabled',
    );
  });

  it('hydrates the storefront with the server session instead of waiting for a client fetch', () => {
    render(
      <AuthProvider
        authEnabled
        session={{
          user: { id: 'admin', name: '系统管理员', role: 'SUPER_ADMIN' },
          expires: '2027-01-30T00:00:00.000Z',
        }}
      >
        <span>storefront</span>
      </AuthProvider>,
    );

    expect(screen.getByText('storefront').parentElement?.getAttribute('data-auth-session')).toBe(
      '系统管理员',
    );
  });
});
