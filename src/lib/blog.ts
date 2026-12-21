export interface BlogPost {
  title: string;
  url: string;
  date: Date;
  categories: string[];
}

const FEED_URL = 'https://blog.shibayan.jp/rss';

const decodeEntities = (text: string) =>
  text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();

const pick = (xml: string, tag: string) => {
  const match = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? decodeEntities(match[1]) : '';
};

const fetchFeed = async (attempts = 2): Promise<string> => {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(FEED_URL, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (error) {
      if (i >= attempts) throw error;
    }
  }
};

/**
 * Fetches the latest posts from the blog's RSS feed at build time.
 * Returns an empty list on any failure so a feed outage never breaks the build.
 */
export async function getLatestPosts(limit = 5): Promise<BlogPost[]> {
  try {
    const xml = await fetchFeed();

    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
      .map(([, item]) => ({
        title: pick(item, 'title'),
        url: pick(item, 'link'),
        date: new Date(pick(item, 'pubDate')),
        categories: [...item.matchAll(/<category>([\s\S]*?)<\/category>/g)].map(([, c]) => decodeEntities(c)),
      }))
      .filter((post) => post.title && post.url.startsWith('https://') && !Number.isNaN(post.date.getTime()))
      .slice(0, limit);
  } catch (error) {
    console.warn(`[blog] Failed to load ${FEED_URL}: ${error}`);
    return [];
  }
}
