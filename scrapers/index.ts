import { fetchPage, scpUrl } from "../utils/http.js";
import { parseIndexPage } from "../parsers/article.ts";
import { logger } from "../utils/logger.js";
import type { DiscoverOptions } from "../types/scp.js";

const SERIES_PATHS: readonly string[] = [
	"/scp-series",
	"/scp-series-2",
	"/scp-series-3",
	"/scp-series-4",
	"/scp-series-5",
	"/scp-series-6",
	"/scp-series-7",
];

/**
 * Fetch all series index pages and return a sorted, de-duplicated list
 * of relative article paths, e.g. ["/scp-001", "/scp-002", ...].
 */
export async function discoverArticleUrls({
	maxSeries,
}: DiscoverOptions = {}): Promise<string[]> {
	const series = maxSeries ? SERIES_PATHS.slice(0, maxSeries) : SERIES_PATHS;
	const allPaths = new Set<string>();

	for (const path of series) {
		const url = scpUrl(path);
		logger.info("Fetching series index", { url });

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

// Run standalone:  npm run scrape:index
const isMain = process.argv[1]?.endsWith("indexScraper.ts");
if (isMain) {
	const paths = await discoverArticleUrls({ maxSeries: 1 });
	console.log(`Discovered ${paths.length} article paths`);
	console.log(paths.slice(0, 10));
}
