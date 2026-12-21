export type ListSource = 'imdb' | 'google';
export const publicListMobileUserAgent = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36';
export const imdbIdSource = String.raw`tt\d{7,9}`;

export function parsePublicListUrl(input: string): { url: string; source: ListSource } | null {
  const value = input.trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][\w+.-]*:/i.test(value) ? value : `https://${value}`);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const host = url.hostname.toLowerCase();
    url.hash = '';
    if (['imdb.com', 'www.imdb.com', 'm.imdb.com'].includes(host)
      && /^\/(?:list\/ls\d+|user\/ur\d+\/watchlist)\/?$/i.test(url.pathname)) {
      return { url: url.href, source: 'imdb' };
    }
    if (['google.com', 'www.google.com'].includes(host)
      && /^\/interests\/saved\/[\w-][\w/-]*\/?$/i.test(url.pathname)) {
      return { url: url.href, source: 'google' };
    }
  } catch {
    // An incomplete or malformed link cannot be loaded.
  }
  return null;
}

export const publicListError = 'Couldn’t read this list. Make sure anyone with the link can view it, or import a CSV instead.';

export function logListExtraction(
  stage: 'direct-fetch' | 'webview-jsonld' | 'webview-dom' | 'timeout',
  detail: Record<string, unknown>,
) {
  if (__DEV__) console.warn(`[Import Library] ${stage}`, detail);
}

export function isPublicListMessage(sender: string, pageUrl: string, requestedUrl: string): boolean {
  const page = parsePublicListUrl(pageUrl);
  const requested = parsePublicListUrl(requestedUrl);
  if (!page || !requested || page.source !== requested.source) return false;
  try {
    const from = new URL(sender);
    const current = new URL(page.url);
    const original = new URL(requested.url);
    const path = (url: URL) => url.pathname.replace(/\/$/, '');
    // Android's native bridge may report only the sender's origin.
    return from.origin === current.origin && path(current) === path(original)
      && (path(from) === '' || path(from) === path(current));
  } catch {
    return false;
  }
}

const imdbStructuredPattern = String.raw`/title/(tt\d{7,9})(?=/|[?"'#]|\s|$)|"(tt\d{7,9})"`;
const imdbTitlePath = new RegExp(String.raw`^/title/(${imdbIdSource})(?:/|$)`, 'i');

export function extractImdbHtmlIds(html: string): string[] {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  const extract = (text: string, pattern: string) => [...new Set(
    [...text.matchAll(new RegExp(pattern, 'gi'))].map((match) => (match[1] ?? match[2]).toLowerCase()),
  )];
  const jsonLd = scripts.filter(([, attrs]) => /\btype\s*=\s*["']?application\/ld\+json(?=["'\s>]|$)/i.test(attrs));
  const lists = jsonLd.filter(([, , content]) => /"@type"\s*:\s*"ItemList"/i.test(content));
  const ldIds = extract((lists.length ? lists : jsonLd).map(([, , content]) => content).join('\n'), imdbStructuredPattern);
  const nextIds = extract(scripts.filter(([, attrs]) => /\bid\s*=\s*["']?__NEXT_DATA__(?=["'\s>]|$)/i.test(attrs))
    .map(([, , content]) => content).join('\n'), imdbStructuredPattern);
  if (ldIds.length || nextIds.length) return [...new Set([...ldIds, ...nextIds])];
  const body = html.replace(/<(script|style|nav|header|footer|aside)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const main = /<main\b[^>]*>([\s\S]*?)<\/main\s*>/i.exec(body)?.[1] ?? body;
  const ids = new Set<string>();
  for (const [, href] of main.matchAll(/<a\b[^>]*\s+href\s*=\s*["']([^"']+)["']/gi)) {
    try {
      const link = new URL(href, 'https://www.imdb.com');
      const id = imdbTitlePath.exec(link.pathname)?.[1];
      if (id && /^(?:www\.|m\.)?imdb\.com$/i.test(link.hostname)) ids.add(id.toLowerCase());
    } catch {
      // Ignore malformed hrefs.
    }
  }
  return [...ids];
}

const imdbScript = String.raw`
  function readItems() {
    var decode = function (text) {
      return Array.from(text.matchAll(new RegExp(${JSON.stringify(imdbStructuredPattern)}, 'gi')), function (match) {
        return (match[1] || match[2]).toLowerCase();
      });
    };
    var jsonLd = Array.from(document.querySelectorAll('script[type="application/ld+json"]'), function (node) { return node.textContent || ''; });
    var lists = jsonLd.filter(function (text) { return /"@type"\s*:\s*"ItemList"/i.test(text); });
    var structured = decode((lists.length ? lists : jsonLd).join('\n'));
    var next = document.getElementById('__NEXT_DATA__');
    if (next) structured = structured.concat(decode(next.textContent || ''));
    if (structured.length) return {stage: 'webview-jsonld', items: structured};

    var list = document.querySelector('.lister-list,[data-testid="list-page-mc"],[data-testid="list-page"],[data-testid="watchlist-page"]')
      || document.querySelector('main,[role="main"]') || document.body;
    var items = Array.from(list.querySelectorAll('a[href*="/title/tt"]')).flatMap(function (link) {
      if (link.closest('header,nav,footer,aside,[role="navigation"]')) return [];
      var url = new URL(link.href, location.href);
      var id = /^\/title\/(tt\d{7,9})(?:\/|$)/i.exec(url.pathname);
      return id && /^(?:www\.|m\.)?imdb\.com$/i.test(url.hostname) ? [id[1].toLowerCase()] : [];
    });
    return {stage: 'webview-dom', items: items};
  }
`;

const googleScript = String.raw`
  function readItems() {
    var root = document.querySelector('main,[role="main"]') || document.body;
    var ignore = /^(?:sign in|share|save|saved|collections?|see (?:more|all)|learn more|show more|more (?:options|actions)|open(?: link)?|visit|google|menu|settings|add(?: item)?|edit|remove|delete|privacy|terms|help|back|next|cancel)$/i;
    function visible(element) {
      return element.getClientRects().length > 0 && !element.closest('[hidden],[aria-hidden="true"],header,nav,footer,aside,[role="navigation"],button')
        && getComputedStyle(element).visibility === 'visible';
    }
    function title(element) {
      var text = (element.getAttribute('aria-label') || element.innerText || '').split(/\r?\n/)[0].replace(/\s+/g, ' ').trim();
      return text.length > 1 && text.length <= 240 && /\p{L}/u.test(text)
        && !ignore.test(text) && !/^(?:https?:\/\/|www\.)/i.test(text) ? text : '';
    }
    var entries = Array.from(root.querySelectorAll('[role="listitem"],li,article,[role="article"],[itemtype*="ListItem"],[data-url],[data-href],[role="link"]'));
    var titles = entries.flatMap(function (item) {
      if (item.querySelector('[role="listitem"],li,article,[role="article"]')) return [];
      var labels = Array.from(item.querySelectorAll('[itemprop="name"],h2,h3,h4,[role="heading"],a[href]')).filter(visible);
      var value = labels.map(title).find(Boolean)
        || (visible(item) && item.matches('[data-url],[data-href],[role="link"]') ? title(item) : '');
      return value ? [value] : [];
    });
    if (titles.length) return titles;
    return Array.from(root.querySelectorAll('a[href]')).filter(function (link) {
      if (!visible(link)) return false;
      var url = new URL(link.href, location.href);
      return url.protocol === 'https:' && (!/(^|\.)google\.com$/i.test(url.hostname) || url.pathname === '/url' || url.pathname === '/search');
    }).map(title).filter(Boolean);
  }
`;

export function publicListScript(source: ListSource) {
  return `(function () {
    if (window.__markReadingList) return;
    window.__markReadingList = true;
    ${source === 'imdb' ? imdbScript : googleScript}
    var deadline = Date.now() + 15000;
    function send(message) {
      message.pageUrl = location.href;
      message.pageTitle = document.title;
      window.ReactNativeWebView.postMessage(JSON.stringify(message));
    }
    function read() {
      try {
        var result = readItems();
        var items = Array.from(new Set(${source === 'imdb' ? 'result.items' : 'result'})).slice(0, 5000);
        if (items.length) {
          send({ type: 'result', stage: ${source === 'imdb' ? 'result.stage' : "'webview-dom'"},
            candidates: items.map(function (item) { return ${source === 'imdb' ? '{ imdbId: item }' : '{ title: item }'}; }) });
          return;
        }
      } catch {}
      if (Date.now() < deadline) setTimeout(read, 600);
      else send({ type: 'timeout', stage: 'timeout' });
    }
    read();
  })(); true;`;
}
