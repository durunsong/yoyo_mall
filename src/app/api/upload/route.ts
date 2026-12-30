import { NextRequest, NextResponse } from 'next/server';
import { OSS_FOLDERS } from '@/lib/oss';
import { imageTypes, maxFileSize, uploadImages } from './upload-images';

export function POST(request: NextRequest) {
  return uploadImages(request, 'products');
}

export async function GET() {
  return NextResponse.json({
    success: true,
    message: '通用文件上传API - 上传到阿里云OSS',
    supportedMethods: ['POST'],
    supportedTypes: imageTypes,
    maxFileSize: `${maxFileSize / 1024 / 1024}MB`,
    folders: OSS_FOLDERS,
    endpoint: '/api/upload',
    description: '支持单文件和多文件上传，自动上传到阿里云OSS',
  });
}
