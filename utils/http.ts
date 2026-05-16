import type { FetchOptions } from "../types/scp.js";

const BASE_URL = process.env["BASE_URL"] ?? "https://scp-wiki.wikidot.com";
const DELAY_MS = Number(process.env["REQUEST_DELAY_MS"] ?? 1500);

const USER_AGENT =
	"scp-archiver-bot/1.0 (educational project; contact: you@example.com)";

export const sleep = (ms: number): Promise<void> =>
	new Promise((r) => setTimeout(r, ms));

/**
 * Fetch a URL with retries and a polite delay before every request.
 * Throws on final failure so callers can decide how to handle it.
 */
export async function fetchPage(
	url: string,
	{ retries = 3, retryDelay = 3000 }: FetchOptions = {},
): Promise<string> {
	await sleep(DELAY_MS);

	let lastError: unknown;

	for (let attempt = 1; attempt <= retries; attempt++) {
		try {
			const res = await fetch(url, {
				headers: {
					"User-Agent": USER_AGENT,
					Accept: "text/html,application/xhtml+xml",
				},
				signal: AbortSignal.timeout(15_000),
			});

			if (!res.ok) {
				throw new Error(`HTTP ${res.status} for ${url}`);
			}

			return await res.text();
		} catch (err) {
			lastError = err;
			if (attempt === retries) break;

			const wait = retryDelay * attempt;
			const msg = err instanceof Error ? err.message : String(err);
			console.warn(
				`[fetch] Attempt ${attempt} failed for ${url}: ${msg}. Retrying in ${wait}ms…`,
			);
			await sleep(wait);
		}
	}

	throw lastError;
}

/** Build a full SCP wiki URL from a relative path, e.g. "/scp-173" */
export const scpUrl = (path: string): string => `${BASE_URL}${path}`;
