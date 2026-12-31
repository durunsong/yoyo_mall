import Image from 'next/image';
import type { PageInput } from '@/lib/navigation/store-pages';
export function StoreArticle({
  page,
}: {
  page: Omit<PageInput, 'locale'> & { locale: string };
}) {
  return (
    <article
      lang={page.locale}
      className="mx-auto max-w-3xl space-y-5 px-5 py-10 break-words"
    >
      <h1 className="text-3xl font-semibold">{page.title}</h1>
      {page.image && (
        <Image
          unoptimized
          src={page.image}
          width={960}
          height={540}
          alt={page.alt}
          className="h-auto w-full rounded-lg"
        />
      )}
      <p className="leading-relaxed whitespace-pre-line">{page.body}</p>
    </article>
  );
}
