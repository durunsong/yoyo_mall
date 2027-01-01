/**
 * Footer组件
 * 网站底部，包含链接、联系信息、社交媒体等
 * 从数据库读取配置
 */

'use client';
import { localLink } from '@/lib/i18n/locale';

import { shoppingAllowed } from '@/lib/performance';
import { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Mail,
  Phone,
  MapPin,
} from 'lucide-react';
import { Facebook, Twitter, Instagram, Youtube } from '@/components/ui/social-icons';
import { useStaticTranslations } from '@/hooks/use-i18n';
import { serviceNavigation, footerName, footerTitle, footerPagesWithoutServices } from '@/lib/navigation/support';
import { filterUsableSocialLinks } from '@/lib/footer/social';

import { useFooterConfig } from '@/hooks/use-footer-config';

// 图标映射
const iconMap: Record<string, typeof Mail> = {
  Mail,
  Phone,
  MapPin,
  Facebook,
  Twitter,
  Instagram,
  Youtube,
};

function observePreference(notify: () => void) {
  window.addEventListener('shopping-consent', notify);
  return () => window.removeEventListener('shopping-consent', notify);
}

export function Footer({ brand = 'Yobuy', introduction }: { brand?: string; introduction?: string }) {
  const { t, locale } = useStaticTranslations('layout');
  const tracking = useSyncExternalStore(observePreference, () => {
    try { return shoppingAllowed() || sessionStorage.getItem('shopping-opt-in') === 'revoking'; }
    catch { return false; }
  }, () => false);
  const [saving, setSaving] = useState(false);
  const [trackingFailed, setFailed] = useState(false);
  async function toggleTracking() {
    setSaving(true);
    setFailed(false);
    try {
      if (tracking) sessionStorage.setItem('shopping-opt-in', 'revoking');
      const result = await fetch('/api/shopping-events', {
        method: tracking ? 'DELETE' : 'POST', signal: AbortSignal.timeout(4000), referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json' },
        body: tracking ? undefined : JSON.stringify({ consent: true, search: true }),
      });
      if (!result.ok) throw Error();
      sessionStorage.removeItem('shopping-offer');
      if (tracking) sessionStorage.removeItem('search-opt-in');
      else sessionStorage.setItem('search-opt-in', 'yes');
      if (tracking) sessionStorage.removeItem('shopping-opt-in');
      else sessionStorage.setItem('shopping-opt-in', String(Date.now() + 86400000));
      window.dispatchEvent(new Event('shopping-consent'));
    } catch { setFailed(true); } finally { setSaving(false); }
  }
  const { data: footerConfig, failed, retry } = useFooterConfig();
  const { items: services, title } = serviceNavigation(locale, footerConfig);
  const sections = footerConfig?.sections.map(section => ({
    ...section,
    title: footerTitle(section,locale),
    links: section.links.filter(link => link.href !== '/faq' && !services.some(service => service.href === link.href)),
  })).filter(section => section.links.length) ?? [];

  // Newsletter 订阅状态
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const socialLinks = filterUsableSocialLinks(footerConfig?.socials ?? []);
  // 处理订阅提交
  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email) {
      setMessage({ type: 'error', text: t('footer.newsletter.message.emailRequired') });
      return;
    }

    setIsSubmitting(true);
    setMessage(null);

    try {
      const response = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, source: 'footer' }),
      });

      const data = await response.json();

      if (data.success) {
        setMessage({
          type: 'success',
          text: data.message || t('footer.newsletter.message.success'),
        });
        setEmail(''); // 清空输入框
      } else {
        setMessage({ 
          type: 'error', 
          text: data.message || t('footer.newsletter.message.error'), 
        });
      }
    } catch (error) {
      console.error('订阅失败:', error);
      setMessage({ type: 'error', text: t('footer.newsletter.message.error') });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <footer className="w-full overflow-x-hidden bg-slate-950 text-white">
      {/* Newsletter Section */}
      <div className="w-full overflow-x-hidden border-b border-slate-200 bg-slate-100 py-10">
        <div className="container mx-auto px-4">
          <div className="flex flex-col items-center justify-between gap-6 md:flex-row">
            <div className="text-center md:text-left">
              <h3 className="mb-2 text-2xl font-bold text-slate-900">
                {t('footer.newsletter.title')}
              </h3>
              <p className="text-sm text-slate-600">
                {t('footer.newsletter.subtitle')}
              </p>
            </div>
            <div className="w-full min-w-0 max-w-md md:w-auto">
              <form onSubmit={handleSubscribe} className="flex flex-col gap-2">
                <div className="flex w-full md:w-auto">
                  <input
                    type="email"
                    placeholder={t('footer.newsletter.inputPlaceholder')}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isSubmitting}
                    autoComplete="email"
                    data-lpignore="true"
                    data-form-type="other"
                    className="min-w-0 flex-1 rounded-l-lg border border-slate-300 bg-white px-4 py-3 text-gray-900 placeholder:text-gray-500 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 disabled:bg-gray-100 disabled:cursor-not-allowed md:w-80"
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="whitespace-nowrap rounded-r-lg bg-slate-900 px-8 py-3 font-semibold text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-400 disabled:opacity-60"
                  >
                    {isSubmitting
                      ? t('footer.newsletter.buttonLoading')
                      : t('footer.newsletter.button')}
                  </button>
                </div>
                {message && (
                  <p className={`text-sm font-medium ${message.type === 'success' ? 'text-green-700' : 'text-amber-800'}`}>
                    {message.text}
                  </p>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Content */}
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-6">
          {/* Company Info */}
          <div className="lg:col-span-2">
            <div className="mb-4">
              <Link href={`/${locale}`} prefetch={false} className="flex items-center">
                <Image
                  src="/icons/web-logo.svg"
                  alt={brand}
                  width={160}
                  height={50}
                  className="h-8 w-auto"
                />
                <span className="sr-only">{brand}</span>
              </Link>
            </div>
            <p className="mb-5 max-w-xs text-sm leading-6 text-slate-300">
              {introduction || t('footer.companyDescription')}
            </p>

            {/* Contact Info - 从数据库加载 */}
            <div className="space-y-2.5 text-sm text-slate-300">
              {failed && <button className="underline" onClick={retry}>
                {locale === 'zh-CN' ? '页脚加载失败，重试' : locale === 'ja-JP' ? 'フッターを再読み込み' : 'Retry loading footer'}
              </button>}
              {footerConfig?.contacts.map((contact) => {
                  const IconComponent = contact.icon && iconMap[contact.icon] ? iconMap[contact.icon] : contact.type === 'phone' ? Phone : contact.type === 'address' ? MapPin : Mail;
                  const href = contact.type === 'email' ? `mailto:${contact.value}` : contact.type === 'phone' ? `tel:${contact.value.replace(/[^+\d]/g, '')}` : null;
                  return (
                    <div key={contact.id} className="flex items-start gap-2">
                      <IconComponent className="mt-0.5 h-4 w-4 shrink-0" />
                      {href ? <a className="wrap-anywhere hover:text-white" href={href}>{contact.value}</a> : <span className="text-balance wrap-anywhere">{contact.value}</span>}
                    </div>
                  );
                })}
            </div>
          </div>
          <nav aria-label={locale === 'zh-CN' ? '选购' : locale === 'ja-JP' ? 'ショッピング' : 'Shop'}>
            <h4 className="mb-4 text-sm font-semibold tracking-wide text-white">{locale === 'zh-CN' ? '选购' : locale === 'ja-JP' ? 'ショッピング' : 'Shop'}</h4>
            <ul className="space-y-2.5">
              {[
                { href: '/products', name: locale === 'zh-CN' ? '全部商品' : locale === 'ja-JP' ? 'すべての商品' : 'All products' },
                { href: '/categories', name: locale === 'zh-CN' ? '商品分类' : locale === 'ja-JP' ? 'カテゴリー' : 'Categories' },
                { href: '/deals', name: locale === 'zh-CN' ? '优惠活动' : locale === 'ja-JP' ? 'セール' : 'Deals' },
              ].map(link => (
                <li key={link.href}>
                  <Link className="text-sm text-slate-300 transition-colors hover:text-white" href={localLink(locale, link.href)}>{link.name}</Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label={title('support')}>
            <h4 className="mb-4 text-sm font-semibold tracking-wide text-white">{t('footer.sections.customer.title')}</h4>
            <ul className="space-y-2.5">
              {footerPagesWithoutServices(footerConfig?.pages?.filter(page => page.footer) ?? []).map(page => (
                <li key={page.id}>
                  <Link className="text-sm text-slate-300 transition-colors hover:text-white" href={page.href}>{page.name}</Link>
                </li>
              ))}
              {services.filter(link => !['/privacy', '/terms'].includes(link.href)).map(link => (
                <li key={link.href}><Link className="text-sm text-slate-300 transition-colors hover:text-white" href={localLink(locale,link.href)}>{link.name}</Link></li>
              ))}
            </ul>
          </nav>
          <nav aria-label={t('footer.sections.account.title')}>
            <h4 className="mb-4 text-sm font-semibold tracking-wide text-white">{t('footer.sections.account.title')}</h4>
            <ul className="space-y-2.5">
              {[
                { href: '/account/orders', name: t('footer.sections.account.links.orders') },
                { href: '/account/wishlist', name: t('footer.sections.account.links.wishlist') },
                { href: '/account/addresses', name: t('footer.sections.account.links.addresses') },
                { href: '/account/settings', name: t('footer.sections.account.links.settings') },
              ].map(link => (
                <li key={link.href}>
                  <Link className="text-sm text-slate-300 transition-colors hover:text-white" href={link.href}>{link.name}</Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label={t('footer.sections.legal.title')}>
            <h4 className="mb-4 text-sm font-semibold tracking-wide text-white">{t('footer.sections.legal.title')}</h4>
            <ul className="space-y-2.5">
              {services.filter(link => ['/privacy', '/terms'].includes(link.href)).map(link => (
                <li key={link.href}><Link className="text-sm text-slate-300 transition-colors hover:text-white" href={localLink(locale,link.href)}>{link.name}</Link></li>
              ))}
            </ul>
          </nav>
          {sections.map((section) => (
              <div key={section.id}>
                <h4 className="mb-4 text-sm font-semibold tracking-wide text-white">{section.title}</h4>
                <ul className="space-y-2.5">
                  {section.links.map((link) => (
                    <li key={link.id}>
                      <Link
                        href={localLink(locale,link.href)}
                        target={link.openInNew ? '_blank' : undefined}
                        rel={link.openInNew ? 'noopener noreferrer' : undefined}
                        className="text-sm text-slate-300 transition-colors hover:text-white"
                      >
                        {footerName(link, locale)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
        </div>
      </div>

      {/* Bottom Footer */}
      <div className="border-t border-white/10">
        <div className="container mx-auto px-4 py-6">
          <div className="flex flex-col items-center justify-between md:flex-row">
            <div className="mb-4 text-sm text-slate-300 md:mb-0">
              © {new Date().getUTCFullYear()} {brand}. {t('footer.allRightsReserved')}
            </div>

            {/* Social Links */}
            {process.env.NEXT_PUBLIC_SHOPPING_ANALYTICS === '1' && (
              <div className="text-sm text-gray-300">
                <button type="button" disabled={saving} onClick={toggleTracking} className="min-h-11 underline">
                  {tracking ? t('footer.stopTracking') : t('footer.allowTracking')}
                </button>
                {trackingFailed && <p role="alert">{t('footer.trackingFailed')}</p>}
              </div>
            )}
            {socialLinks.length > 0 && (
              <div className="flex items-center space-x-4">
                <span className="hidden text-sm text-gray-300 md:inline">
                  {t('footer.followUs')}:
                </span>
                {socialLinks.map((social) => {
                  const Icon = iconMap[social.icon] || Mail;
                  return (
                    <Link
                      key={social.name}
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`text-gray-300 transition-colors ${social.color || 'hover:text-white'}`}
                      aria-label={social.name}
                    >
                      <Icon className="h-5 w-5" />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
