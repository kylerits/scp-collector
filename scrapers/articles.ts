import pLimit from "p-limit";
import { fetchPage, scpUrl } from "../utils/http.ts";
import { parseArticle } from "../parsers/article.ts";
import { upsertArticle, syncTags, getExistingIds } from "../db/client.ts";
import { logger } from "../utils/logger.ts";
import type {
	ScrapeResult,
	ScrapeOptions,
	ScrapeStats,
} from "../types/scp.d.ts";

const CONCURRENCY = Number(process.env["CONCURRENCY"] ?? 3);

/**
 * Scrape a single article path, parse it, and upsert it into Supabase.
 * Always resolves (never throws) — errors are captured in the result type.
 */
export async function scrapeArticle(path: string): Promise<ScrapeResult> {
	const url = scpUrl(path);

	try {
		const html = await fetchPage(url);
		const article = parseArticle(html, url);

		if (!article) {
			return {
				success: false,
				url,
				data: null,
				error: "Parse returned null — not a numbered SCP?",
			};
		}

		const { error: dbErr } = await upsertArticle(article);
		if (dbErr) throw dbErr;

		const { error: tagErr } = await syncTags(article.scp_id, article.tags);
		if (tagErr) {
			logger.warn("Tag sync failed (article still saved)", {
				scp_id: article.scp_id,
				error: tagErr.message,
			});
		}

		return { success: true, url, data: article, error: null };
	} catch (err) {
		const error = err instanceof Error ? err.message : String(err);
		return { success: false, url, data: null, error };
	}
}

/**
 * Scrape a list of article paths with concurrency control.
 * Returns aggregate stats after all tasks complete.
 */
export async function scrapeArticles(
	paths: string[],
	{ skipExisting = true, onResult }: ScrapeOptions = {},
): Promise<ScrapeStats> {
	const limit = pLimit(CONCURRENCY);

	let targets = paths;
	if (skipExisting) {
		const existing = await getExistingIds();
		targets = paths.filter((p) => {
			const m = p.match(/scp-(\d+)/i);
			if (!m?.[1]) return true;
			const id = `SCP-${String(parseInt(m[1], 10)).padStart(3, "0")}`;
			return !existing.has(id);
		});
		logger.info(
			`Skipping ${paths.length - targets.length} already-scraped articles`,
		);
	}

	logger.info(`Scraping ${targets.length} articles`, {
		concurrency: CONCURRENCY,
	});

	const stats: ScrapeStats = { success: 0, failed: 0, errors: [] };

	const tasks = targets.map((path) =>
		limit(async () => {
			const result = await scrapeArticle(path);

			if (result.success) {
				stats.success++;
				logger.success(`Saved ${result.data.scp_id}`, {
					title: result.data.title,
				});
			} else {
				stats.failed++;
				stats.errors.push({ path, error: result.error });
				logger.error(`Failed ${path}`, { error: result.error });
			}

			onResult?.(result);
		}),
	);

	await Promise.all(tasks);

	logger.info("Scrape complete", {
		success: stats.success,
		failed: stats.failed,
	});

	return stats;
}

// Run standalone:  npm run scrape:article [/scp-173]
const isMain = process.argv[1]?.endsWith("articleScraper.ts");
if (isMain) {
	const testPath = process.argv[2] ?? "/scp-173";
	const result = await scrapeArticle(testPath);
	console.dir(result, { depth: null });
}
