export interface BlogPost {
  title: string;
  url: string;
  date: Date;
  categories: string[];
}

const FEED_URL = 'https://blog.shibayan.jp/rss';

const NAMED_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/**
 * Decodes XML text content in a single pass: CDATA sections are kept verbatim,
 * and each entity reference is decoded exactly once.
 */
const decodeEntities = (text: string) =>
  text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(#[xX][0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (match, cdata, entity) => {
      if (cdata !== undefined) return cdata;
      if (entity[0] !== '#') return NAMED_ENTITIES[entity];
      const codePoint = entity[1] === 'x' || entity[1] === 'X' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    })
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
