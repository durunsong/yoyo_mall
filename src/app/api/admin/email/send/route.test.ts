/** @jest-environment node */
import { POST } from './route';
import { dispatch } from '@/lib/server/campaigns';
jest.mock('@/lib/auth', () => ({
  auth: async () => ({ user: { id: 'operator', role: 'ADMIN' } }),
}));
jest.mock('@/lib/server/admin-audit', () => ({ rejected: jest.fn() }));
jest.mock('@/lib/server/campaigns', () => ({ dispatch: jest.fn() }));
it.each([
  ['SINGLE', ['buyer']],
  ['ALL', []],
])(
  'an unreviewed %s request cannot bypass approval',
  async (recipientType, recipientIds) => {
    const r = await POST(
      new Request('http://localhost/api/admin/email/send', {
        method: 'POST',
        body: JSON.stringify({
          subject: 'Local test',
          htmlContent: '<p>Local test message</p>',
          recipientType,
          recipientIds,
          complianceAccepted: true,
        }),
      }),
    );
    expect(r.status).toBe(400);
    expect(dispatch).not.toHaveBeenCalled();
  },
);
