/** @jest-environment node */
import { NextRequest } from 'next/server';
import { mediaInUse } from '@/lib/server/store-pages';
import { auth } from '@/lib/auth';
import { deleteFile, deleteFiles, uploadFile } from '@/lib/oss';
import { POST } from './route';
import { POST as uploadImage } from './image/route';
import { DELETE } from './delete/route';

jest.mock('@/lib/server/store-pages', () => ({
  mediaInUse: jest.fn().mockResolvedValue(false),
}));
jest.mock('@/lib/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/oss', () => ({
  OSS_FOLDERS: { AVATARS: 'avatars', PRODUCTS: 'products', BANNERS: 'banners' },
  uploadFile: jest
    .fn()
    .mockResolvedValue({ success: true, url: '/image', key: 'image' }),
  deleteFile: jest.fn(),
  deleteFiles: jest.fn(),
}));
const session = auth as jest.Mock;
beforeEach(() => {
  jest.clearAllMocks();
  session.mockResolvedValue(null);
});
function request(folder: string, type = folder) {
  const body = new FormData();
  body.append('folder', folder);
  body.append('type', type);
  body.append('file', new Blob(['image'], { type: 'image/png' }), 'test.png');
  return new NextRequest('http://localhost/api/upload', {
    method: 'POST',
    body,
  });
}
it.each([POST, uploadImage, DELETE])(
  'requires login before parsing the body (%#)',
  async handler => {
    expect((await handler(new NextRequest('http://localhost'))).status).toBe(
      401,
    );
  },
);
it('limits customers to the avatar directory and preserves the single upload contract', async () => {
  session.mockResolvedValue({ user: { id: 'customer', role: 'CUSTOMER' } });
  expect((await POST(request('products', 'avatar'))).status).toBe(403);
  expect((await uploadImage(request('banners'))).status).toBe(403);
  expect((await DELETE(new NextRequest('http://localhost'))).status).toBe(403);
  expect(deleteFile).not.toHaveBeenCalled();
  expect(deleteFiles).not.toHaveBeenCalled();
  expect(uploadFile).not.toHaveBeenCalled();
  expect(await (await POST(request('avatar'))).json()).toMatchObject({
    url: '/image',
    urls: ['/image'],
  });
  expect(uploadFile).toHaveBeenCalledWith(
    expect.objectContaining({ folder: 'avatars' }),
  );
});
it.each(['ADMIN', 'SUPER_ADMIN'])(
  'accepts banner uploads for %s and reports storage deletion failures',
  async role => {
    session.mockResolvedValue({ user: { id: 'admin', role } });
    expect(await (await POST(request('banners'))).json()).toMatchObject({
      url: '/image',
      data: [{ key: 'image' }],
    });
    expect(uploadFile).toHaveBeenCalledWith(
      expect.objectContaining({ folder: 'banners' }),
    );
    jest.mocked(deleteFile).mockResolvedValue(false);
    const response = await DELETE(
      new NextRequest('http://localhost', {
        method: 'DELETE',
        body: JSON.stringify({ key: 'image' }),
      }),
    );
    expect(response.status).toBe(500);
  },
);

it('reports a storage failure separately from an invalid file', async () => {
  session.mockResolvedValue({ user: { id: 'admin', role: 'ADMIN' } });
  jest
    .mocked(uploadFile)
    .mockRejectedValueOnce(new Error('storage unavailable'));
  expect((await POST(request('banners'))).status).toBe(500);
});

it('keeps two uploads with the same original name on distinct object keys', async () => {
  session.mockResolvedValue({ user: { id: 'admin', role: 'ADMIN' } });
  await POST(request('products'));
  await POST(request('products'));
  const names = jest
    .mocked(uploadFile)
    .mock.calls.map(([options]) => options.filename);
  expect(names[0]).toMatch(/^[a-f0-9-]+\.png$/);
  expect(names[0]).not.toBe(names[1]);
});
it('rejects invalid keys or a single referenced object before removing any of a batch', async () => {
  session.mockResolvedValue({ user: { id: 'admin', role: 'ADMIN' } });
  const remove = (keys: string[]) =>
    DELETE(
      new NextRequest('http://localhost', {
        method: 'DELETE',
        body: JSON.stringify({ keys }),
      }),
    );
  for (const key of [
    'a/../file.png',
    'a/%66ile.png',
    '/a/file.png',
    'a\\file.png',
  ])
    expect((await remove([key])).status).toBe(400);

  jest.mocked(mediaInUse).mockResolvedValueOnce(true);
  expect((await remove(['a/free.png', 'a/used.png'])).status).toBe(409);
  expect(deleteFiles).not.toHaveBeenCalled();
});
