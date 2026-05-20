import { discoverArticleUrls } from "./scrapers/index";
import { scrapeArticles } from "./scrapers/articles";
import { logger } from "./utils/logger";

const maxSeries = process.env["MAX_SERIES"]
	? Number(process.env["MAX_SERIES"])
	: undefined;
const maxPages = process.env["MAX_PAGES"]
	? Number(process.env["MAX_PAGES"])
	: undefined;
const forceFallback = process.env["FORCE_FALLBACK"] === "true";

logger.info("SCP scraper starting", {
	discovery: forceFallback ? "series-pages" : "sitemap",
	maxPages: maxPages ?? "all",
	maxSeries: maxSeries ?? "all",
});

const paths = await discoverArticleUrls({ maxSeries, maxPages, forceFallback });

if (paths.length === 0) {
	logger.error("No article paths found — check discovery output");
	process.exit(1);
}

const stats = await scrapeArticles(paths, {
	skipExisting: true,
	onResult: (_result) => {
		// Hook for live progress, webhooks, metrics, etc.
	},
});

if (stats.failed > 0) {
	logger.warn("Some articles failed", { count: stats.failed });
	logger.warn("Failed paths", { errors: stats.errors });
}

process.exit(stats.failed > 0 ? 1 : 0);
