'use client';
import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from 'react';
import type { PageLink } from '@/lib/navigation/store-pages';
import { useStaticTranslations } from '@/hooks/use-i18n';
import type { Locale } from '@/lib/i18n/locale';
import {
  serviceNavigation,
  type StoreInfoSlug,
} from '@/lib/navigation/support';
// Footer配置类型
interface FooterLink {
  id: string;
  name: string;
  nameEn?: string;
  nameZh?: string;
  href: string;
  isActive: boolean;
  openInNew: boolean;
}

interface FooterSection {
  id: string;
  key: string;
  title: string;
  titleEn?: string;
  titleZh?: string;
  isActive: boolean;
  links: FooterLink[];
}

interface FooterContact {
  id: string;
  type: string;
  label: string;
  value: string;
  icon?: string;
}

interface FooterSocial {
  id?: string;
  name: string;
  icon: string;
  href: string;
  color?: string;
}

interface FooterConfig {
  pages?: PageLink[];
  policies?: Record<Locale, Partial<Record<StoreInfoSlug, string[]>>>;
  sections: FooterSection[];
  contacts: FooterContact[];
  socials: FooterSocial[];
}

const FooterContext = createContext<{
  data: FooterConfig | null;
  failed: boolean;
  retry: () => void;
} | null>(null);

export function FooterConfigProvider({
  children,
  path = '',
}: {
  children: ReactNode;
  path?: string;
}) {
  // A persistent layout must not reuse yesterday's approval on a new service visit.
  const { locale, preferences } = useStaticTranslations('layout');
  const key = JSON.stringify([
    path,
    locale,
    preferences?.owner,
    preferences?.previous,
  ]);
  const [snapshot, setSnapshot] = useState<{
    key: string;
    data: FooterConfig | null;
  }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let current = true;
    const policy = /^\/(privacy|terms)\/?$/.exec(path)?.[1];
    const query = new URLSearchParams({ locale });
    if (policy) query.set('agreement', policy);
    fetch('/api/footer-config?' + query, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(response => {
        if (!response.ok) throw new Error('Footer unavailable');
        return response.json();
      })
      .then(data => {
        if (current) setSnapshot({ key, data });
      })
      .catch(() => {
        if (current) setSnapshot({ key, data: null });
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      current = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt, key, locale, path]);

  function retry() {
    setSnapshot(undefined);
    setAttempt(n => n + 1);
  }
  const current = snapshot?.key === key ? snapshot.data : undefined;
  return (
    <FooterContext.Provider
      value={{ data: current ?? null, failed: current === null, retry }}
    >
      {children}
    </FooterContext.Provider>
  );
}
export function useFooterConfig() {
  const config = useContext(FooterContext);
  if (!config) throw new Error('FooterConfigProvider is required');
  return config;
}

export function useServiceNavigation(locale: Locale) {
  const data = useContext(FooterContext)?.data;
  return { ...serviceNavigation(locale, data), pages: data?.pages ?? [] };
}
