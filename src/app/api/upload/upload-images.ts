import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { isAdmin } from '@/lib/authz';
import { OSS_FOLDERS, uploadFile, type UploadResult } from '@/lib/oss';

export const imageTypes = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
];
export const maxFileSize = 10 * 1024 * 1024;

function dimension(
  value: FormDataEntryValue | null,
  fallback: number,
  max = 4096,
) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback;
}

export async function uploadImages(
  request: NextRequest,
  fallback: 'products' | 'temp',
) {
  const user = (await auth())?.user;
  if (!user?.id)
    return NextResponse.json(
      { success: false, error: '请先登录' },
      { status: 401 },
    );
  const form = await request.formData().catch(() => null);
  if (!form)
    return NextResponse.json(
      { success: false, error: '无效的上传表单' },
      { status: 400 },
    );
  const target = form.get('folder') || form.get('type') || fallback;
  const folder =
    Object.values(OSS_FOLDERS).find(
      name => name === target || name === `${target}s`,
    ) ?? fallback;
  if (!isAdmin(user.role) && folder !== OSS_FOLDERS.AVATARS) {
    return NextResponse.json(
      { success: false, error: '无权上传到此目录' },
      { status: 403 },
    );
  }
  const files = ['files', 'file', 'image'].flatMap(key => form.getAll(key));
  if (!files.length)
    return NextResponse.json(
      { success: false, error: '请选择要上传的文件' },
      { status: 400 },
    );
  const data: UploadResult[] = [];
  const errors: string[] = [];
  let storageFailed = false;
  for (const file of files) {
    if (
      typeof file === 'string' ||
      !imageTypes.includes(file.type.toLowerCase()) ||
      !file.size ||
      file.size > maxFileSize
    ) {
      errors.push('请上传不超过 10MB 的有效图片');
      continue;
    }
    try {
      const result = await uploadFile({
        file: Buffer.from(await file.arrayBuffer()),
        filename: `${crypto.randomUUID()}.${file.type.toLowerCase().slice(6)}`,
        originalName: file.name,
        mimeType: file.type,
        folder,
        generateThumbnail: form.get('generateThumbnail') === 'true',
        compress: true,
        maxWidth: dimension(form.get('maxWidth'), 1920),
        maxHeight: dimension(form.get('maxHeight'), 1080),
        quality: dimension(form.get('quality'), 85, 100),
      });
      if (result.success && result.url) data.push(result);
      else throw new Error('Upload failed');
    } catch {
      storageFailed = true;
      errors.push(`${file.name} 上传失败`);
    }
  }
  const first = data[0];
  return NextResponse.json(
    {
      success: !!first,
      data,
      urls: data.map(item => item.url),
      url: first?.url,
      key: first?.key,
      thumbnailUrl: first?.thumbnailUrl,
      errors: errors.length ? errors : undefined,
      error: first ? undefined : errors[0],
      message: first ? `成功上传 ${data.length} 个文件` : '没有文件上传成功',
    },
    { status: first ? 200 : storageFailed ? 500 : 400 },
  );
}
