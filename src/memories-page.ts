import { z } from "zod";

export const memoryStance = z.enum(["for", "against"]);

/** One memory of the central store, as the daemon memory routes give it. */
export const storedMemory = z.object({
	id: z.string(),
	repo: z.string(),
	kind: z.string(),
	state: z.string(),
	text: z.string(),
	author: z.string(),
	run_id: z.string().nullable(),
	ticket: z.string().nullable(),
	paths: z.array(z.string()),
	concepts: z.array(z.string()),
	created_at: z.string(),
	supersedes: z.string().nullable().default(null),
	basis: z.string().nullable().default(null),
	duplicates: z.array(z.string()).default([]),
});

/** One evidence record of a memory: an event of a run, or the vote of a person. */
export const memoryEvidence = z.object({
	memory_id: z.string(),
	kind: z.string(),
	event: z.string(),
	run_id: z.string().nullable(),
	ticket: z.string().nullable(),
	created_at: z.string(),
});

/** One state change of a memory. */
export const memoryStateChange = z.object({
	memory_id: z.string(),
	previous: z.string(),
	state: z.string(),
	created_at: z.string(),
});

/** `GET /repos/{owner}/{name}/memories/all`: one page of the memories that match the query, newest first, with their evidence, the count of the matches, and the matches of the kind and the text in each state. */
export const memoryListing = z.object({
	memories: z.array(storedMemory),
	evidence: z.array(memoryEvidence),
	total: z.number(),
	counts: z.record(z.string(), z.number()),
});

/** The memories on one page of the Memories tab. */
export const memoriesPageSize = 20;

/** The filters and the page of `GET /api/memories/:owner/:name`. The page counts from 0, and `all` reads every match. */
export const memoryListQuery = z.object({
	state: z.string().min(1).optional(),
	kind: z.string().min(1).optional(),
	text: z.string().trim().min(1).optional(),
	page: z.literal("all").or(z.coerce.number().int().min(0)).default(0),
});

/** The query of the factory listing that reads page `query.page` of `limit` memories. The factory gives every match to a query with no limit. */
export function listingParams(
	query: MemoryListQuery,
	limit: number = memoriesPageSize,
): URLSearchParams {
	const params = new URLSearchParams();
	for (const key of ["state", "kind", "text"] as const) {
		const value = query[key];
		if (value !== undefined) {
			params.set(key, value);
		}
	}
	if (query.page !== "all") {
		params.set("limit", String(limit));
		params.set("offset", String(query.page * limit));
	}
	return params;
}

/** `POST /repos/{owner}/{name}/memories/reviews`: the id of the review job that the factory starts. */
export const memoryReviewStarted = z.object({ id: z.string() });

/** One claim that a synthesis finds: the text of one merged memory and the memories it replaces. */
export const mergeClaim = z.object({
	text: z.string(),
	memories: z.array(z.string()),
});

/** `GET /repos/{owner}/{name}/memories/reviews/{id}`: a review job, with the findings of its checks. */
export const memoryReviewJob = z.object({
	id: z.string(),
	state: z.enum(["running", "done", "failed"]),
	error: z.string().nullable().default(null),
	findings: z
		.array(
			z.object({
				kind: z.string(),
				memories: z.array(z.string()),
				detail: z.string(),
			}),
		)
		.default([]),
	progress: z
		.object({
			step: z.enum(["reading", "checking", "judging"]),
			checked: z.number(),
			total: z.number(),
		})
		.nullable()
		.default(null),
	claims: z.array(mergeClaim).nullable().default(null),
});

/** `GET /repos/{owner}/{name}/memories/{id}`: one memory, its state changes and its evidence, oldest first. */
export const memoryHistory = z.object({
	memory: storedMemory,
	changes: z.array(memoryStateChange),
	evidence: z.array(memoryEvidence),
});

/** The body of `POST /api/memories/:owner/:name/:id/votes`. */
export const memoryStanceBody = z.object({ stance: memoryStance });

/** The corrections of one memory, each a route of the daemon under `/repos/{owner}/{name}/memories/{id}`. */
export const memoryCorrection = z.enum([
	"supersede",
	"undo",
	"suppress",
	"restore",
]);

/** The body of a supersede: the new text, and the evidence that the claim of the old memory is wrong. */
export const supersedeBody = z.object({
	text: z.string().trim().min(1),
	evidence: z.string().trim().min(1),
});

/** The body of `POST /api/memories/:owner/:name/merges`: the duplicate memories, and the one text that replaces them. */
export const mergeBody = z.object({
	memories: z.array(z.string().min(1)).min(2),
	text: z.string().trim().min(1),
});

/** The body of `POST /api/memories/:owner/:name/syntheses`: the memories that an agent combines. */
export const synthesisBody = z.object({
	memories: z.array(z.string().min(1)).min(2),
});

export type MemoryStance = z.infer<typeof memoryStance>;
export type MemoryListing = z.infer<typeof memoryListing>;
export type MemoryListQuery = z.infer<typeof memoryListQuery>;
export type MemoryHistory = z.infer<typeof memoryHistory>;
export type MemoryReviewJob = z.infer<typeof memoryReviewJob>;
export type MemoryCorrection = z.infer<typeof memoryCorrection>;
export type SupersedeBody = z.infer<typeof supersedeBody>;
export type MergeBody = z.infer<typeof mergeBody>;
export type MergeClaim = z.infer<typeof mergeClaim>;
export type SynthesisBody = z.infer<typeof synthesisBody>;

/** A listing as the daemon sends it, before the defaults of the schema apply. */
export type MemoryListingReply = z.input<typeof memoryListing>;

/** A history as the daemon sends it, before the defaults of the schema apply. */
export type MemoryHistoryReply = z.input<typeof memoryHistory>;

/** A correction of one memory, as the factory reader sends it. Only a supersede has a body. */
export type MemoryCorrectionRequest =
	| ({ correction: "supersede" } & SupersedeBody)
	| { correction: Exclude<MemoryCorrection, "supersede"> };

/** A vote or a correction: the history that the factory answers, the reason of a refusal, "not served" on a 404 that names no reason, or null when the factory did not answer. */
export type MemoryWriteResult =
	MemoryHistory | "not served" | { refused: string } | null;

/** A memory as the Memories tab shows it. */
export type MemoryRow = {
	id: string;
	kind: string;
	state: string;
	text: string;
	author: string;
	paths: string[];
	concepts: string[];
	createdAt: string;
	/** The memory that this memory supersedes. */
	supersedes: string | null;
	/** The evidence that the author of a supersede gave. */
	basis: string | null;
	/** The memories that a merge replaced with this memory. */
	duplicates: string[];
	/** The voters whose newest vote is for the memory. */
	votesFor: number;
	/** The voters whose newest vote is against the memory. */
	votesAgainst: number;
};

export type MemoryRepo = {
	/** The repo slug, `owner/name`. */
	repo: string;
	/** The name of the factory that the repo's memories come from. */
	factory: string;
	/** The memories of the repo, in every state. */
	total: number;
	/** The memories of the repo in each state. */
	counts: Record<string, number>;
	/** True when the factory has no memory route, or no central store holds the repo. */
	notServed: boolean;
	/** True when the factory did not answer the read. */
	unreachable: boolean;
};

/** `GET /api/memories/:owner/:name`: one page of the memories of a repo that match the query, newest first. */
export type MemoryList = {
	repo: string;
	factory: string;
	rows: MemoryRow[];
	/** The memories that match the query, on every page. */
	total: number;
	/** The memories that match the kind and the text of the query, in each state. */
	counts: Record<string, number>;
	notServed: boolean;
	unreachable: boolean;
};

/** `GET /api/memories/:owner/:name/reviews/latest`: the state of the newest review of the repo, how far it has got, and each group of memories in search that its checks find to hold one claim. */
export type MemoryReviewAnswer = {
	state: "none" | MemoryReviewJob["state"];
	error: string | null;
	groups: MemoryRow[][];
	progress: MemoryReviewJob["progress"];
};

/** `GET /api/memories/:owner/:name/syntheses/:id`: the state of a synthesis, and each claim that its agent found in the memories. */
export type MemorySynthesisAnswer = {
	state: MemoryReviewJob["state"];
	error: string | null;
	claims: MergeClaim[];
};

/** `GET /api/memories`: each repo that a factory run names. */
export type MemoriesPage = { repos: MemoryRepo[] };

export type MemoryStateStep = { previous: string; state: string; at: string };

export type MemoryEvidenceRow = {
	kind: string;
	event: string;
	runId: string | null;
	ticket: string | null;
	at: string;
};

/** `GET /api/memories/:owner/:name/:id`, and the answer of a vote. */
export type MemoryHistoryAnswer = {
	repo: string;
	memory: MemoryRow | null;
	changes: MemoryStateStep[];
	evidence: MemoryEvidenceRow[];
	notServed: boolean;
};

const voteKinds: Record<string, "for" | "against"> = {
	voted_for: "for",
	voted_against: "against",
};

/** The newest vote of each voter counts. `evidence` comes oldest first. */
function votesOf(
	evidence: readonly z.infer<typeof memoryEvidence>[],
	memoryId: string,
): { votesFor: number; votesAgainst: number } {
	const newest = new Map<string, "for" | "against">();
	for (const record of evidence) {
		const stance = voteKinds[record.kind];
		if (record.memory_id === memoryId && stance !== undefined) {
			newest.set(record.event, stance);
		}
	}
	const stances = [...newest.values()];
	return {
		votesFor: stances.filter((stance) => stance === "for").length,
		votesAgainst: stances.filter((stance) => stance === "against").length,
	};
}

export function memoryRow(
	memory: z.infer<typeof storedMemory>,
	evidence: readonly z.infer<typeof memoryEvidence>[],
): MemoryRow {
	return {
		id: memory.id,
		kind: memory.kind,
		state: memory.state,
		text: memory.text,
		author: memory.author,
		paths: memory.paths,
		concepts: memory.concepts,
		createdAt: memory.created_at,
		supersedes: memory.supersedes,
		basis: memory.basis,
		duplicates: memory.duplicates,
		...votesOf(evidence, memory.id),
	};
}

export function historyAnswer(
	repo: string,
	history: MemoryHistory | null,
	notServed: boolean,
): MemoryHistoryAnswer {
	return {
		repo,
		memory:
			history === null ? null : memoryRow(history.memory, history.evidence),
		changes:
			history?.changes.map((change) => ({
				previous: change.previous,
				state: change.state,
				at: change.created_at,
			})) ?? [],
		evidence:
			history?.evidence.map((record) => ({
				kind: record.kind,
				event: record.event,
				runId: record.run_id,
				ticket: record.ticket,
				at: record.created_at,
			})) ?? [],
		notServed,
	};
}
