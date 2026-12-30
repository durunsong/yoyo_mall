/**
 * 文件删除API接口
 * 支持单文件和批量删除
 */

import { NextRequest, NextResponse } from 'next/server';
import { mediaInUse } from '@/lib/server/store-pages';
import { deleteFile, deleteFiles } from '@/lib/oss';

import { auth } from '@/lib/auth';
import { isAdmin } from '@/lib/authz';

export async function DELETE(request: NextRequest) {
  const user = (await auth())?.user;
  if (!user?.id || !isAdmin(user.role)) {
    return NextResponse.json(
      { success: false, error: '无权删除文件' },
      { status: user?.id ? 403 : 401 },
    );
  }
  const body = await request.json().catch(() => null);
  const keys = body?.key ? [body.key] : body?.keys;
  if (
    !Array.isArray(keys) ||
    !keys.length ||
    keys.length > 1000 ||
    keys.some(
      key =>
        typeof key !== 'string' ||
        key.length > 1024 ||
        key
          .split('/')
          .some(
            (part: string) =>
              !/^[-a-zA-Z0-9_.]+$/.test(part) || part === '.' || part === '..',
          ),
    )
  ) {
    return NextResponse.json(
      { success: false, error: '请提供有效的文件标识' },
      { status: 400 },
    );
  }
  try {
    if (await mediaInUse(keys))
      return NextResponse.json(
        { success: false, error: '素材被页面、历史版本或商品引用，不能删除' },
        { status: 409 },
      );
    if (body.key) {
      if (!(await deleteFile(body.key))) throw new Error('Delete failed');
      return NextResponse.json({
        success: true,
        message: '文件删除成功',
        deletedKey: body.key,
      });
    }
    await deleteFiles(keys);
    return NextResponse.json({
      success: true,
      message: `成功删除 ${keys.length} 个文件`,
      deletedKeys: keys,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: '文件删除失败' },
      { status: 500 },
    );
  }
}

// 支持的HTTP方法说明
export async function GET() {
  return NextResponse.json({
    message: '文件删除API',
    supportedMethods: ['DELETE'],
    usage: {
      singleFile: {
        method: 'DELETE',
        body: { key: 'file-key-to-delete' },
      },
      multipleFiles: {
        method: 'DELETE',
        body: { keys: ['key1', 'key2', 'key3'] },
      },
    },
  });
}
