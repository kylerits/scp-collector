import { discoverArticleUrls } from "./scrapers/index.ts";
import { scrapeArticles } from "./scrapers/articles.ts";
import { logger } from "./utils/logger.ts";

const maxSeries = process.env["MAX_SERIES"]
	? Number(process.env["MAX_SERIES"])
	: undefined;

logger.info("SCP scraper starting", { maxSeries: maxSeries ?? "all" });

const paths = await discoverArticleUrls({ maxSeries });

if (paths.length === 0) {
	logger.error("No article paths found — check index scraper output");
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
