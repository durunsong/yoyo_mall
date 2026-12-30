/** @jest-environment node */
import { NextRequest } from 'next/server';
import { POST } from './route';
import { sendEmail } from '@/lib/resend';
import { audience } from '@/lib/server/audiences';
jest.mock('@/lib/auth', () => ({
  auth: async () => ({
    user: { id: 'operator', role: 'ADMIN', email: 'admin@example.invalid' },
  }),
}));
jest.mock('@/lib/server/admin-audit', () => ({ audit: jest.fn() }));
jest.mock('@/lib/server/audiences', () => ({ audience: jest.fn() }));
jest.mock('@/lib/server/system-settings', () => ({
  getSystemSettings: async () => ({}),
}));
jest.mock('@/lib/email/compliance', () => ({
  buildComplianceFooter: () => ({ html: '', text: '', meta: {} }),
}));
jest.mock('@/lib/resend', () => ({
  sendEmail: jest.fn().mockResolvedValue({ success: true }),
}));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: async () => ({ id: 'operator', role: 'ADMIN' }) },
    $transaction: (fn: () => unknown) => fn(),
    adminEmailLog: { create: async () => ({ id: 'log' }) },
  },
}));
const request = (type: string, ids: string[]) =>
  POST(
    new NextRequest('http://localhost/api/admin/email/send', {
      method: 'POST',
      body: JSON.stringify({
        subject: 'Local test',
        htmlContent: '<p>Local test message</p>',
        recipientType: type,
        recipientIds: ids,
        complianceAccepted: true,
      }),
    }),
  );
it('rechecks permission after selection and never promotes an empty selection to ALL', async () => {
  const initial = {
    recipients: [{ id: 'buyer', email: 'buyer@example.invalid' }],
  };
  jest
    .mocked(audience)
    .mockResolvedValueOnce(initial as never)
    .mockResolvedValueOnce({ recipients: [] } as never)
    .mockResolvedValue(initial as never);
  const response = await request('SINGLE', ['buyer']);
  expect((await response.json()).data.failureCount).toBe(1);
  expect((await request('ALL', [])).status).toBe(400);
  expect(sendEmail).not.toHaveBeenCalled();
});
