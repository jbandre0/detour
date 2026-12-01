// Pure helpers for the photo-album link on visits and trips. Wayfarer stores only the link, never the photos.

const MAX = 2000;

/** Shown when a pasted album link cannot be used. */
export const LINK_ERROR = "That isn't a web link. Paste the album link (it starts with https://).";

/**
 * What a person pasted, made safe to store: trimmed, `https://` added when there is no scheme, http(s) only.
 * Returns '' for nothing, or null when it is not a usable web link (spaces, another scheme such as `javascript:`,
 * no dot in the host, too long).
 */
export function cleanLink(input: string | null | undefined): string | null {
  const s = (input ?? '').trim();
  if (!s) return '';
  if (/\s/.test(s) || s.length > MAX) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s.replace(/^\/+/, '');
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (!u.hostname.includes('.')) return null;
  return u.href.length > MAX ? null : u.href;
}

/** A value that is safe to put in an href, or null. Use when rendering anything that came from storage. */
export function safeHref(url: string | null | undefined): string | null {
  const c = cleanLink(url);
  return c ? c : null;
}

/** Which service a link is: "Google Photos", "Apple Photos", otherwise the site's name. */
export function linkLabel(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return 'Link';
  }
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  const path = u.pathname.toLowerCase();
  if (host === 'photos.app.goo.gl' || host === 'photos.google.com') return 'Google Photos';
  if (host === 'goo.gl' && path.startsWith('/photos')) return 'Google Photos';
  if (host === 'icloud.com' || host.endsWith('.icloud.com')) {
    if (path.startsWith('/photos') || path.startsWith('/sharedalbum')) return 'Apple Photos';
    return 'iCloud';
  }
  return host;
}
