import pLimit from "p-limit";
import { fetchPage, scpUrl, sleep } from "../utils/http.js";
import {
	parseSitemapIndex,
	parseSitemapPage,
	SITEMAP_INDEX_URL,
} from "../parsers/sitemap";
import { parseIndexPage } from "../parsers/article";
import { logger } from "../utils/logger.js";
import type { DiscoverOptions } from "../types/scp.js";

// Sitemap pages are lightweight XML — we can fetch them a bit faster
// than full article pages, but still be polite.
const SITEMAP_CONCURRENCY = 4;

// Fallback series list pages used if the sitemap is unavailable
const SERIES_PATHS: readonly string[] = [
	"/scp-series",
	"/scp-series-2",
	"/scp-series-3",
	"/scp-series-4",
	"/scp-series-5",
	"/scp-series-6",
	"/scp-series-7",
];

// ─────────────────────────────────────────────
// Sitemap strategy
// ─────────────────────────────────────────────

/**
 * Fetch and parse the sitemap index, then fetch all page-level sub-sitemaps
 * concurrently and extract SCP article paths from them.
 */
async function discoverViaSitemap(maxPages?: number): Promise<string[]> {
	logger.info("Fetching sitemap index", { url: SITEMAP_INDEX_URL });

	const indexXml = await fetchPage(SITEMAP_INDEX_URL);
	let subSitemaps = parseSitemapIndex(indexXml);

	if (subSitemaps.length === 0) {
		throw new Error("Sitemap index returned no page sub-sitemaps");
	}

	if (maxPages) subSitemaps = subSitemaps.slice(0, maxPages);

	logger.info(`Found ${subSitemaps.length} page sub-sitemaps — fetching…`);

	const allPaths = new Set<string>();
	const limit = pLimit(SITEMAP_CONCURRENCY);

	await Promise.all(
		subSitemaps.map((url, i) =>
			limit(async () => {
				try {
					await sleep(300 * i); // stagger requests slightly
					const xml = await fetchPage(url);
					const paths = parseSitemapPage(xml);
					paths.forEach((p) => allPaths.add(p));
					logger.success(`Parsed ${paths.length} paths`, {
						sitemap: url.split("/").pop(),
					});
				} catch (err) {
					const msg = err instanceof Error ? err.message : String(err);
					logger.warn("Failed to fetch sub-sitemap (skipping)", {
						url,
						error: msg,
					});
				}
			}),
		),
	);

	return [...allPaths].sort();
}

// ─────────────────────────────────────────────
// Series-page fallback strategy
// ─────────────────────────────────────────────

async function discoverViaSeriesPages(maxSeries?: number): Promise<string[]> {
	const series = maxSeries ? SERIES_PATHS.slice(0, maxSeries) : SERIES_PATHS;
	const allPaths = new Set<string>();

	for (const path of series) {
		const url = scpUrl(path);
		logger.info("Fetching series index (fallback)", { url });

		try {
			const html = await fetchPage(url);
			const paths = parseIndexPage(html);
			paths.forEach((p) => allPaths.add(p));
			logger.success(`Found ${paths.length} articles`, {
				series: path,
				total: allPaths.size,
			});
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			logger.error("Failed to fetch series index", { url, error: msg });
		}
	}

	return [...allPaths].sort();
}

// ─────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────

/**
 * Discover all SCP article paths.
 *
 * Tries the sitemap first — it's faster and more complete than scraping
 * series pages. Falls back to series pages if the sitemap is unavailable.
 *
 * @param options.maxSeries  - Limit series pages fetched (fallback mode only)
 * @param options.maxPages   - Limit sitemap sub-pages fetched (useful for dev)
 * @param options.forceFallback - Skip sitemap and use series pages directly
 */
export async function discoverArticleUrls({
	maxSeries,
	maxPages,
	forceFallback = false,
}: DiscoverOptions = {}): Promise<string[]> {
	if (!forceFallback) {
		try {
			const paths = await discoverViaSitemap(maxPages);
			logger.success(`Sitemap discovery complete`, { total: paths.length });
			return paths;
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			logger.warn("Sitemap unavailable — falling back to series pages", {
				error: msg,
			});
		}
	}

	const paths = await discoverViaSeriesPages(maxSeries);
	logger.success(`Series-page discovery complete`, { total: paths.length });
	return paths;
}

// Run standalone:  npm run scrape:index
const isMain = process.argv[1]?.endsWith("indexScraper.ts");
if (isMain) {
	const useFallback = process.argv.includes("--fallback");
	const paths = await discoverArticleUrls({
		maxPages: 2,
		forceFallback: useFallback,
	});
	console.log(`\nDiscovered ${paths.length} article paths`);
	console.log(paths.slice(0, 10));
}
