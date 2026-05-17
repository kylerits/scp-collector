import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";
import type { ScpArticle } from "../types/scp.d.ts";

type Series = "I" | "II" | "III" | "IV" | "V" | "VI" | "VII" | "VIII+";

function deriveSeries(n: number): Series {
	if (n <= 999) return "I";
	if (n <= 1999) return "II";
	if (n <= 2999) return "III";
	if (n <= 3999) return "IV";
	if (n <= 4999) return "V";
	if (n <= 5999) return "VI";
	if (n <= 6999) return "VII";
	return "VIII+";
}

/**
 * Parse a raw SCP article page into structured data.
 * Returns null if the URL doesn't match a numbered SCP.
 */
export function parseArticle(html: string, url: string): ScpArticle | null {
	const $ = cheerio.load(html);

	const urlMatch = url.match(/\/scp-(\d+)/i);
	if (!urlMatch?.[1]) return null;

	const scpNumber = parseInt(urlMatch[1], 10);
	const scpId = `SCP-${String(scpNumber).padStart(3, "0")}`;

	// Wikidot page title: "SCP-173 - The Sculpture"
	const pageTitle = $("#page-title").text().trim();
	const title =
		(pageTitle || scpId).replace(/^SCP-\d+\s*[-–]\s*/i, "").trim() || scpId;

	const $content = $("#page-content");

	// Extract object class from the containment procedures table
	let objectClass: string | null = null;
	$content.find("p, td").each((_: number, el: AnyNode) => {
		if (objectClass) return;
		const text = $(el).text();
		const match = text.match(/Object\s+Class:\s*(\S+)/i);
		if (match?.[1]) {
			objectClass = match[1].replace(/[^a-zA-Z-]/g, "");
		}
	});

	// Strip nav/rating/footer noise before capturing HTML
	$content
		.find(".page-rate-widget-box, .licensebox, #breadcrumbs, .footnotes-footer")
		.remove();

	const contentHtml = $content.html()?.trim() ?? null;
	const contentText = $content.text().replace(/\s+/g, " ").trim() || null;

	const tags: string[] = [];
	$(".page-tags a").each((_: number, el: AnyNode) => {
		const tag = $(el).text().trim();
		if (tag) tags.push(tag);
	});

	const ratingRaw = parseInt(
		$(".rate-points .number").first().text().trim(),
		10,
	);
	const rating = Number.isNaN(ratingRaw) ? null : ratingRaw;

	return {
		scp_id: scpId,
		scp_number: scpNumber,
		title,
		url,
		object_class: objectClass,
		content_html: contentHtml,
		content_text: contentText,
		tags,
		rating,
		series: deriveSeries(scpNumber),
		scraped_at: new Date().toISOString(),
	};
}

/**
 * Parse an SCP series index page to extract relative article paths.
 * Returns paths like ["/scp-001", "/scp-002", ...]
 */
export function parseIndexPage(html: string): string[] {
	const $ = cheerio.load(html);
	const paths = new Set<string>();

	const SCP_PATH_RE = /^\/scp-\d+$/i;

	$(".series")
		.find("a[href]")
		.each((_: number, el: AnyNode) => {
			const href = $(el).attr("href");
			if (href && SCP_PATH_RE.test(href)) paths.add(href);
		});

	// Fallback: scan all links if the .series selector found nothing
	if (paths.size === 0) {
		$("a[href]").each((_: number, el: AnyNode) => {
			const href = $(el).attr("href");
			if (href && SCP_PATH_RE.test(href)) paths.add(href);
		});
	}

	return [...paths];
}
