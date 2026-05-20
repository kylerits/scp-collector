export interface ScpArticle {
	scp_id: string; // e.g. "SCP-173"
	scp_number: number; // e.g. 173
	title: string;
	url: string;
	object_class: string | null; // Safe / Euclid / Keter / etc.
	content_html: string | null;
	content_text: string | null;
	tags: string[];
	rating: number | null;
	series: string | null; // "I" | "II" | ...
	scraped_at: string; // ISO 8601
}

export interface ScpTag {
	name: string;
	slug: string;
}

export interface ScpArticleTag {
	scp_id: string;
	tag_slug: string;
}

export type ScrapeSuccess = {
	success: true;
	url: string;
	data: ScpArticle;
	error: null;
};

export type ScrapeFailure = {
	success: false;
	url: string;
	data: null;
	error: string;
};

export type ScrapeResult = ScrapeSuccess | ScrapeFailure;

export interface ScrapeOptions {
	skipExisting?: boolean;
	onResult?: (result: ScrapeResult) => void;
}

export interface ScrapeStats {
	success: number;
	failed: number;
	errors: Array<{ path: string; error: string }>;
}

export interface DiscoverOptions {
	maxSeries?: number | undefined; // limit series pages fetched (fallback mode)
	maxPages?: number | undefined; // limit sitemap sub-pages fetched (dev/testing)
	forceFallback?: boolean | undefined; // skip sitemap, use series pages directly
}

export interface FetchOptions {
	retries?: number;
	retryDelay?: number;
}
