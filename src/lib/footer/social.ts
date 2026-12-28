export function filterUsableSocialLinks<T extends { href: string }>(links: T[]): T[] {
  return links.filter((link) => {
    const href = link.href.trim();
    let url: URL;
    try {
      url = new URL(href);
    } catch {
      return false;
    }
    if (!['https:', 'http:'].includes(url.protocol)) return false;
    const platform = /^(?:www\.)?(?:facebook|twitter|instagram|youtube)\.com$/i;
    return !platform.test(url.hostname) || url.pathname !== '/';
  });
}
