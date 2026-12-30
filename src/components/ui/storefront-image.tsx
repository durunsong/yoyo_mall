import Image, { type ImageProps } from 'next/image';

// Only optimize origins allowed by next.config. Keep local and custom CDN URLs intact.
const remote =
  /^https:\/\/(?:images\.unsplash\.com|via\.placeholder\.com|[\w.-]+\.(?:cloudinary|aliyuncs)\.com)\//i;

export function StorefrontImage({
  src,
  alt,
  ...props
}: Omit<ImageProps, 'src'> & {
  src: string;
  ref?: React.Ref<HTMLImageElement>;
}) {
  return (
    <Image
      {...props}
      src={src}
      alt={alt}
      fill
      unoptimized={!remote.test(src)}
    />
  );
}
