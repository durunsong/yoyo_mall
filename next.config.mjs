import pkg from './package.json' with { type: 'json' };

// nextConfig.env is bundled into browser code. Never forward a secret or a free-form value.
const legacyKey = process.env.STRIPE_PUBLIC_KEY ?? '';
const useLegacyKey =
  !process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY &&
  !process.env.NEXT_PUBLIC_STRIPE_PUBLIC_KEY &&
  (/^pk_test_[a-zA-Z0-9]+$/.test(legacyKey) ||
    (process.env.VERCEL_ENV === 'production' &&
      /^pk_live_[a-zA-Z0-9]+$/.test(legacyKey)));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep urllib’s optional proxy transport lazy, as it is in the Node OSS client.
  serverExternalPackages: ['ali-oss'],
  // next/jest must transform sanitize-html's ESM parser in CommonJS test suites.
  ...(process.env.NODE_ENV === 'test' && {
    transpilePackages: ['htmlparser2', 'domhandler', 'domutils', 'domelementtype', 'dom-serializer', 'entities'],
  }),
  // 图片优化配置
  images: {
    // 支持的图片域名
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'via.placeholder.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.cloudinary.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.aliyuncs.com',
        pathname: '/**',
      },
    ],
    // 图片格式优化
    formats: ['image/avif', 'image/webp'],
    // 图片质量
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // 最小缓存时间（60秒）
    minimumCacheTTL: 60,
  },

  // 性能优化
  compiler: {
    // 移除 console.log (生产环境)
    removeConsole: process.env.NODE_ENV === 'production' ? {
      exclude: ['error', 'warn'],
    } : false,
  },

  // 压缩配置
  compress: true,

  // 启用 React Strict Mode
  reactStrictMode: true,

  // 输出配置 (在 Windows 上可能会有权限问题，需要管理员权限)
  // output: 'standalone',

  // 重定向配置
  async redirects() {
    return [
      {
        source: '/admin',
        destination: '/admin/dashboard',
        permanent: true,
      },
    ];
  },

  // Headers 配置 (安全和性能)
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin',
          },
        ],
      },
      {
        // 静态资源缓存
        source: '/static/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },

  // 环境变量
  env: {
    ...(useLegacyKey ? { NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: legacyKey } : {}),
    NEXT_PUBLIC_APP_NAME: 'Yobuy',
    NEXT_PUBLIC_APP_VERSION: pkg.version,
  },

  // 实验性功能
  experimental: {
    // 优化包导入
    optimizePackageImports: ['lucide-react', '@radix-ui/react-icons'],
  },
};

export default nextConfig;
