'use client';
import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from 'react';
import type { Locale } from '@/lib/i18n/locale';
import type { StoreInfoSlug } from '@/lib/navigation/support';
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

export function FooterConfigProvider({ children }: { children: ReactNode }) {
  const [footerConfig, setFooterConfig] = useState<FooterConfig | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let current = true;
    fetch('/api/footer-config', {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(response => {
        if (!response.ok) throw new Error('Footer unavailable');
        return response.json();
      })
      .then(data => {
        if (current) setFooterConfig(data);
      })
      .catch(() => {
        if (current) setFailed(true);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      current = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);

  function retry() {
    setFailed(false);
    setAttempt(n => n + 1);
  }
  return (
    <FooterContext.Provider value={{ data: footerConfig, failed, retry }}>
      {children}
    </FooterContext.Provider>
  );
}
export function useFooterConfig() {
  const config = useContext(FooterContext);
  if (!config) throw new Error('FooterConfigProvider is required');
  return config;
}
