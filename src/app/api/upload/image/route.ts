import { NextRequest, NextResponse } from 'next/server';
import { OSS_FOLDERS } from '@/lib/oss';
import { imageTypes, maxFileSize, uploadImages } from '../upload-images';

export function POST(request: NextRequest) {
  return uploadImages(request, 'temp');
}

export async function GET() {
  return NextResponse.json({
    message: '图片上传API',
    supportedMethods: ['POST'],
    supportedTypes: imageTypes,
    maxFileSize: `${maxFileSize / 1024 / 1024}MB`,
    folders: OSS_FOLDERS,
  });
}
