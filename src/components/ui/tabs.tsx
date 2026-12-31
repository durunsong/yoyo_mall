'use client';

import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';

import { cn } from '@/lib/utils';

const Tabs = TabsPrimitive.Root;

const timing = { duration: 400, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

// Observe Radix's committed selection, not clicks: controlled, keyboard and
// history changes all follow the same path without duplicating its state.
function TabIndicator() {
  const ref = React.useRef<HTMLSpanElement>(null);

  React.useLayoutEffect(() => {
    const indicator = ref.current!;
    const list = indicator.parentElement!;
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let selected: HTMLElement | undefined;
    let panel: HTMLElement | null = null;
    let height = 0;
    let slide: Animation | undefined;
    let reveal: Animation | undefined;
    let resize: Animation | undefined;

    // Keep the 400ms fade running even if the response replaces a skeleton
    // mid-transition. Only the height needs a new destination.
    function resizePanel(target: HTMLElement) {
      resize?.cancel();
      const end = target.offsetHeight;
      if (height && end && height !== end && !motion?.matches) {
        resize = target.animate(
          [
            { height: `${height}px`, overflow: 'clip' },
            { height: `${end}px`, overflow: 'clip' },
          ],
          timing,
        );
      }
      height = end;
    }

    const pending = new MutationObserver(() => {
      if (!panel || panel.getAttribute('aria-busy') === 'true') return;
      pending.disconnect();
      resizePanel(panel);
    });

    function stop() {
      pending.disconnect();
      slide?.cancel();
      reveal?.cancel();
      resize?.cancel();
      resize = undefined;
    }

    function update() {
      const next = list.querySelector<HTMLElement>(
        '[role="tab"][aria-selected="true"]',
      );
      if (!next || !next.offsetWidth) {
        stop();
        selected = undefined;
        indicator.hidden = true;
        delete list.dataset.positioned;
        return;
      }
      const changed = selected && selected !== next;
      const animate =
        changed && !motion?.matches && typeof indicator.animate === 'function';
      const from = animate ? getComputedStyle(indicator) : null;
      const before = from && {
        transform: from.transform,
        width: from.width,
        height: from.height,
      };
      const target = {
        transform: `translate(${next.offsetLeft}px, ${next.offsetTop}px)`,
        width: `${next.offsetWidth}px`,
        height: `${next.offsetHeight}px`,
      };
      // A resize or translated label can move the target during a slide.
      if (
        !changed &&
        (indicator.style.transform !== target.transform ||
          indicator.style.width !== target.width ||
          indicator.style.height !== target.height)
      ) {
        slide?.cancel();
      }
      indicator.hidden = false;
      list.dataset.positioned = '';
      Object.assign(indicator.style, target);
      if (changed) stop();
      if (before) slide = indicator.animate([before, target], timing);

      // Scroll only the strip; scrollIntoView can move the page or a dialog.
      const left = next.offsetLeft - 4;
      const right = next.offsetLeft + next.offsetWidth + 4 - list.clientWidth;
      if (
        list.clientWidth &&
        (changed || left < list.scrollLeft || right > list.scrollLeft)
      ) {
        list.scrollTo?.({
          left: Math.max(right, Math.min(left, list.scrollLeft)),
          behavior: animate ? 'smooth' : 'instant',
        });
      }

      const nextPanel = document.getElementById(
        next.getAttribute('aria-controls') ?? '',
      );
      if (nextPanel !== panel || changed) {
        if (panel) sizes?.unobserve(panel);
        panel = nextPanel;
        if (panel) {
          if (animate && selected) {
            const direction =
              selected.compareDocumentPosition(next) &
              Node.DOCUMENT_POSITION_FOLLOWING
                ? 1
                : -1;
            reveal = panel.animate(
              [
                { opacity: 0, transform: `translateX(${direction * 10}px)` },
                { opacity: 1, transform: 'none' },
              ],
              timing,
            );
            resizePanel(panel);
            if (panel.getAttribute('aria-busy') === 'true') {
              pending.observe(panel, { attributeFilter: ['aria-busy'] });
            }
          } else {
            height = panel.offsetHeight;
          }
          sizes?.observe(panel);
        }
      }
      selected = next;
    }

    const sizes =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(entries => {
            if (panel && entries.some(entry => entry.target === panel))
              height = panel.offsetHeight;
            if (entries.some(entry => entry.target !== panel)) update();
          });
    function observeTabs() {
      sizes?.disconnect();
      sizes?.observe(list);
      list.querySelectorAll('[role="tab"]').forEach(tab => sizes?.observe(tab));
      if (panel) sizes?.observe(panel);
      update();
    }
    const changes = new MutationObserver(records => {
      if (records.some(record => record.type === 'childList')) observeTabs();
      else update();
    });
    changes.observe(list, {
      attributes: true,
      attributeFilter: ['aria-selected'],
      childList: true,
      subtree: true,
    });
    observeTabs();
    motion?.addEventListener?.('change', stop);
    return () => {
      changes.disconnect();
      sizes?.disconnect();
      motion?.removeEventListener?.('change', stop);
      stop();
    };
  }, []);

  return (
    <span
      ref={ref}
      hidden
      aria-hidden="true"
      className="border-border/80 bg-background pointer-events-none absolute top-0 left-0 -z-10 rounded-md border shadow-sm"
    />
  );
}

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, children, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      'border-border/80 bg-muted/70 text-muted-foreground relative isolate inline-flex min-h-11 max-w-full items-center gap-1 overflow-x-auto rounded-lg border p-1 shadow-sm',
      '[&:not([data-positioned])>[data-state=active]]:border-border/80 [&:not([data-positioned])>[data-state=active]]:bg-background [&:not([data-positioned])>[data-state=active]]:shadow-sm',
      className,
    )}
    {...props}
  >
    <TabIndicator />
    {children}
  </TabsPrimitive.List>
));
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      'ring-offset-background focus-visible:ring-ring data-[state=active]:text-foreground inline-flex min-h-9 shrink-0 items-center justify-center rounded-md border border-transparent px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-[color] duration-[400ms] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none',
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      'ring-offset-background focus-visible:ring-ring mt-2 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none',
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };
