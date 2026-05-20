import * as cheerio from "cheerio";

const SITEMAP_INDEX_URL = "http://scp-wiki.wikidot.com/sitemap.xml";
const SCP_ARTICLE_RE = /^https?:\/\/scp-wiki\.wikidot\.com(\/scp-\d+)$/i;
const PAGE_SITEMAP_RE = /sitemap_page_\d+\.xml$/i;

/**
 * Parse a sitemap index XML document and return the URLs of all
 * page-level sub-sitemaps (sitemap_page_N.xml), ignoring thread/forum sitemaps.
 */
export function parseSitemapIndex(xml: string): string[] {
	// Wikidot serves sitemaps as text/html so cheerio's html parser works fine;
	// we just look for <loc> text nodes regardless of XML/HTML mode.
	const $ = cheerio.load(xml, { xmlMode: true });
	const urls: string[] = [];

	$("loc").each((_: number, el) => {
		const loc = $(el).text().trim();
		if (PAGE_SITEMAP_RE.test(loc)) urls.push(loc);
	});

	return urls;
}

/**
 * Parse a single sitemap_page_N.xml document and extract relative SCP article
 * paths — i.e. only <loc> entries matching /scp-\d+ on scp-wiki.wikidot.com.
 * Returns paths like ["/scp-001", "/scp-173", ...]
 */
export function parseSitemapPage(xml: string): string[] {
	const $ = cheerio.load(xml, { xmlMode: true });
	const paths: string[] = [];

	$("loc").each((_: number, el) => {
		const loc = $(el).text().trim();
		const match = loc.match(SCP_ARTICLE_RE);
		if (match?.[1]) paths.push(match[1].toLowerCase());
	});

	return paths;
}

export { SITEMAP_INDEX_URL };
