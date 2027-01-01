'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

interface TawkApi {
  onBeforeLoad?: () => void;
  onLoad?: () => void;
  onChatHidden?: () => void;
  onChatMaximized?: () => void;
  onChatMinimized?: () => void;
  maximize?: () => void;
  minimize?: () => void;
  hideWidget?: () => void;
  showWidget?: () => void;
  setAttributes?: (
    attributes: Record<string, unknown>,
    callback: (error: unknown) => void,
  ) => void;
  addTags?: (tags: string[], callback: (error: unknown) => void) => void;
}

declare global {
  interface Window {
    Tawk_API?: TawkApi;
    Tawk_LoadStart?: Date;
  }
}

let state: 'hidden' | 'opening' | 'open' = 'hidden';

function hideChat() {
  state = 'hidden';
  window.Tawk_API?.hideWidget?.();
}

function showChat() {
  const api = window.Tawk_API;
  if (state === 'hidden') return hideChat();
  if (state === 'open') return;
  api?.showWidget?.();
  api?.maximize?.();
}

function requestChat() {
  if (state !== 'hidden' || window.location.pathname.startsWith('/admin'))
    return;
  const widgetId = process.env.NEXT_PUBLIC_TAWK_WIDGET_ID;
  const apiKey = process.env.NEXT_PUBLIC_TAWK_API_KEY;
  if (!widgetId || !apiKey) return;

  state = 'opening';
  // 换页后复用已加载的实例，脚本仍在加载时由 onLoad 接手。
  if (window.Tawk_API) {
    if (window.Tawk_API.maximize) showChat();
    return;
  }

  window.Tawk_API = {
    onBeforeLoad() {
      if (state === 'hidden') hideChat();
    },
    onLoad: showChat,
    onChatHidden() {
      state = 'hidden';
    },
    onChatMaximized() {
      if (state === 'hidden') return hideChat();
      state = 'open';
    },
    onChatMinimized() {
      if (state === 'open') hideChat();
    },
  };
  window.Tawk_LoadStart = new Date();
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://embed.tawk.to/${widgetId}/${apiKey}`;
  script.crossOrigin = 'anonymous';
  script.onerror = () => {
    script.remove();
    delete window.Tawk_API;
    delete window.Tawk_LoadStart;
    state = 'hidden';
  };
  document.head.appendChild(script);
}

export function TawkToWidget() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname?.startsWith('/admin')) return;
    // 客服 iframe 内的点击不会冒泡到外层文档。
    function onOutsideClick() {
      if (state === 'open' && window.innerWidth >= 768) {
        window.Tawk_API?.minimize?.();
      }
    }
    document.addEventListener('click', onOutsideClick, true);
    return () => {
      document.removeEventListener('click', onOutsideClick, true);
      hideChat();
    };
  }, [pathname]);

  return null;
}

export const TawkToAPI = {
  maximize: requestChat,
  minimize: () => window.Tawk_API?.minimize?.(),
  toggle: () => (state === 'hidden' ? requestChat() : hideChat()),
  hideWidget: hideChat,
  showWidget: requestChat,
  setAttributes: (attributes: Record<string, unknown>) => {
    window.Tawk_API?.setAttributes?.(attributes, error => {
      if (error) console.error('设置用户属性失败:', error);
    });
  },
  addTags: (tags: string[]) => {
    window.Tawk_API?.addTags?.(tags, error => {
      if (error) console.error('添加标签失败:', error);
    });
  },
};
