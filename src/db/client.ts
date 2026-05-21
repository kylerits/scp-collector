import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database.js";
import type { ScpArticle, ScpTag, ScpArticleTag } from "../types/scp.js";

type ArticleRow = Database["public"]["Tables"]["scp_articles"]["Row"];
type ArticleInsert = Database["public"]["Tables"]["scp_articles"]["Insert"];
type TagInsert = Database["public"]["Tables"]["scp_tags"]["Insert"];
type TagJoinInsert = Database["public"]["Tables"]["scp_article_tags"]["Insert"];

const supabaseUrl = process.env["SUPABASE_URL"];
const supabaseRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];

if (!supabaseUrl || !supabaseRoleKey) {
	throw new Error(
		"Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY — check your .env file.",
	);
}

export const supabase = createClient<Database>(supabaseUrl, supabaseRoleKey, {
	auth: { persistSession: false },
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Strip fields that don't exist on the scp_articles table before upserting.
 * `tags` lives in scp_article_tags and is handled separately by syncTags().
 */
function toArticleRow({ tags: _, ...rest }: ScpArticle): ArticleInsert {
	return rest as ArticleInsert;
}

// ---------------------------------------------------------------------------
// Article operations
// ---------------------------------------------------------------------------

/** Upsert a single article, updating on scp_id conflict. */
export async function upsertArticle(
	article: ScpArticle,
): Promise<{ error: Error | null }> {
	const { error } = await supabase
		.from("scp_articles")
		.upsert(toArticleRow(article), { onConflict: "scp_id" });

	return { error: error ? new Error(error.message) : null };
}

/** Upsert a batch of articles in one round-trip (max ~1000 rows). */
export async function upsertArticles(
	articles: ScpArticle[],
): Promise<{ error: Error | null }> {
	const { error } = await supabase
		.from("scp_articles")
		.upsert(articles.map(toArticleRow), { onConflict: "scp_id" });

	return { error: error ? new Error(error.message) : null };
}

/**
 * Sync an article's tags:
 *  1. Upsert each tag into scp_tags
 *  2. Delete the article's existing join rows
 *  3. Insert fresh join rows
 */
export async function syncTags(
	scpId: string,
	tags: string[],
): Promise<{ error: Error | null }> {
	if (tags.length > 0) {
		const tagRows: TagInsert[] = tags.map((name) => ({
			name,
			slug: name.toLowerCase().replace(/\s+/g, "-"),
		}));

		const { error: tagErr } = await supabase
			.from("scp_tags")
			.upsert(tagRows, { onConflict: "slug", ignoreDuplicates: true });

		if (tagErr) return { error: new Error(tagErr.message) };
	}

	const { error: delErr } = await supabase
		.from("scp_article_tags")
		.delete()
		.eq("scp_id", scpId);

	if (delErr) return { error: new Error(delErr.message) };

	if (tags.length === 0) return { error: null };

	const rows: TagJoinInsert[] = tags.map((name) => ({
		scp_id: scpId,
		tag_slug: name.toLowerCase().replace(/\s+/g, "-"),
	}));

	const { error: insErr } = await supabase
		.from("scp_article_tags")
		.insert(rows);

	return { error: insErr ? new Error(insErr.message) : null };
}

/** Return the set of scp_id values already stored in the database. */
export async function getExistingIds(): Promise<Set<string>> {
	const { data, error } = await supabase.from("scp_articles").select("scp_id");

	if (error) throw new Error(error.message);
	return new Set(
		(data as Array<Pick<ArticleRow, "scp_id">>).map((r) => r.scp_id),
	);
}

export type { Database, ArticleRow };
