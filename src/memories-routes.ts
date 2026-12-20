import type { FactoryRun } from "./domain.ts";
import type { HistoryAnswer } from "./factory-run-history.ts";
import {
	historyAnswer,
	listingParams,
	type MemoriesPage,
	memoryCorrection,
	type MemoryHistory,
	type MemoryList,
	type MemoryListing,
	memoryListQuery,
	type MemoryRepo,
	type MemoryReviewAnswer,
	type MemoryReviewJob,
	type MemoryRow,
	memoryRow,
	memoryStanceBody,
	type MemorySynthesisAnswer,
	type MemoryWriteResult,
	mergeBody,
	supersedeBody,
	synthesisBody,
} from "./memories-page.ts";
import type { FactoryReader, StartedJob } from "./ports.ts";
import { routeTable } from "./route-table.ts";

export type MemoriesRouteOptions = {
	factories: Pick<
		FactoryReader,
		| "runs"
		| "memoryFactory"
		| "memories"
		| "memory"
		| "vote"
		| "correct"
		| "merge"
		| "startReview"
		| "startSynthesis"
		| "review"
	>;
};

function startedResponse(started: StartedJob): Response {
	if (started === null) {
		return Response.json(
			{ error: "the factory did not answer" },
			{ status: 502 },
		);
	}
	if (started === "not served") {
		return Response.json(
			{ error: "the factory does not serve memory reviews" },
			{ status: 404 },
		);
	}
	if ("refused" in started) {
		return Response.json({ error: started.refused }, { status: 422 });
	}
	return Response.json({ id: started.id }, { status: 202 });
}

/** The routes of the Memories tab: the memories of each repo, and the history, votes and corrections of one memory. */
export function memoriesRoutes(options: MemoriesRouteOptions) {
	const latestReview = new Map<string, string>();
	return routeTable({
		"/api/memories": {
			GET: async () => {
				const sources = repoSources(
					options.factories.runs(),
					options.factories.memoryFactory,
				);
				const repos = await Promise.all(
					sources.map(async ({ repo, factory }) =>
						memoryRepo(
							repo,
							factory,
							await options.factories.memories(
								repo,
								listingParams({ page: 0 }, 1),
							),
						),
					),
				);
				return Response.json({ repos } satisfies MemoriesPage);
			},
		},
		"/api/memories/:owner/:name": {
			GET: async (request, server) => {
				// A read of every match can take longer than the idle timeout of Bun.
				server.timeout(request, 0);
				const parsed = memoryListQuery.safeParse(
					Object.fromEntries(new URL(request.url).searchParams),
				);
				if (!parsed.success) {
					return Response.json(
						{ error: "invalid memory query" },
						{ status: 400 },
					);
				}
				const { owner, name } = request.params;
				const repo = `${owner}/${name}`;
				const factory =
					repoSources(
						options.factories.runs(),
						options.factories.memoryFactory,
					).find((source) => source.repo === repo)?.factory ?? "";
				return Response.json(
					memoryList(
						repo,
						factory,
						await options.factories.memories(repo, listingParams(parsed.data)),
					) satisfies MemoryList,
				);
			},
		},
		"/api/memories/:owner/:name/reviews": {
			POST: async (request) => {
				const { owner, name } = request.params;
				const repo = `${owner}/${name}`;
				const started = await options.factories.startReview(repo);
				if (
					typeof started === "object" &&
					started !== null &&
					"id" in started
				) {
					latestReview.set(repo, started.id);
				}
				return startedResponse(started);
			},
		},
		"/api/memories/:owner/:name/reviews/latest": {
			GET: async (request) => {
				const { owner, name } = request.params;
				const repo = `${owner}/${name}`;
				const reviewId = latestReview.get(repo);
				if (reviewId === undefined) {
					return Response.json(reviewAnswer({ state: "none" }));
				}
				const job = await options.factories.review(repo, reviewId);
				if (job === null || job === "not served") {
					return Response.json(
						reviewAnswer({
							state: "failed",
							error: "the factory did not answer the review read",
						}),
					);
				}
				if (job.state !== "done") {
					return Response.json(reviewAnswer(job));
				}
				const listed = await options.factories.memories(
					repo,
					new URLSearchParams(),
				);
				return Response.json(
					reviewAnswer({ ...job, groups: duplicateGroups(job, listed) }),
				);
			},
		},
		"/api/memories/:owner/:name/syntheses": {
			POST: async (request) => {
				const { owner, name } = request.params;
				const parsed = synthesisBody.safeParse(
					await request.json().catch(() => null),
				);
				if (!parsed.success) {
					return Response.json(
						{ error: "invalid synthesis body" },
						{ status: 400 },
					);
				}
				return startedResponse(
					await options.factories.startSynthesis(
						`${owner}/${name}`,
						parsed.data.memories,
					),
				);
			},
		},
		"/api/memories/:owner/:name/syntheses/:id": {
			GET: async (request) => {
				const { owner, name, id } = request.params;
				const job = await options.factories.review(`${owner}/${name}`, id);
				if (job === null || job === "not served") {
					return Response.json({
						state: "failed",
						error: "the factory did not answer the synthesis read",
						claims: [],
					} satisfies MemorySynthesisAnswer);
				}
				return Response.json({
					state: job.state,
					error: job.error,
					claims: job.claims ?? [],
				} satisfies MemorySynthesisAnswer);
			},
		},
		"/api/memories/:owner/:name/:id": {
			GET: async (request) => {
				const { owner, name, id } = request.params;
				const repo = `${owner}/${name}`;
				return historyResponse(repo, await options.factories.memory(repo, id));
			},
		},
		"/api/memories/:owner/:name/:id/votes": {
			POST: async (request) => {
				const parsed = memoryStanceBody.safeParse(
					await request.json().catch(() => null),
				);
				if (!parsed.success) {
					return Response.json({ error: "invalid vote" }, { status: 400 });
				}
				const { owner, name, id } = request.params;
				const repo = `${owner}/${name}`;
				return writeResponse(
					repo,
					await options.factories.vote(repo, id, parsed.data.stance),
				);
			},
		},
		"/api/memories/:owner/:name/merges": {
			POST: async (request, server) => {
				// A merge can take minutes, and Bun closes a connection that is idle for longer than its idle timeout.
				server.timeout(request, 0);
				const parsed = mergeBody.safeParse(
					await request.json().catch(() => null),
				);
				if (!parsed.success) {
					return Response.json({ error: "invalid merge" }, { status: 400 });
				}
				const { owner, name } = request.params;
				const repo = `${owner}/${name}`;
				return writeResponse(
					repo,
					await options.factories.merge(repo, parsed.data),
				);
			},
		},
		"/api/memories/:owner/:name/:id/:correction": {
			POST: async (request) => {
				const parsedCorrection = memoryCorrection.safeParse(
					request.params.correction,
				);
				if (!parsedCorrection.success) {
					return Response.json(
						{ error: "unknown correction" },
						{ status: 404 },
					);
				}
				const { owner, name, id } = request.params;
				const repo = `${owner}/${name}`;
				if (parsedCorrection.data !== "supersede") {
					return writeResponse(
						repo,
						await options.factories.correct(repo, id, {
							correction: parsedCorrection.data,
						}),
					);
				}
				const parsedSupersede = supersedeBody.safeParse(
					await request.json().catch(() => null),
				);
				if (!parsedSupersede.success) {
					return Response.json({ error: "invalid supersede" }, { status: 400 });
				}
				return writeResponse(
					repo,
					await options.factories.correct(repo, id, {
						correction: "supersede",
						...parsedSupersede.data,
					}),
				);
			},
		},
	});
}

function writeResponse(repo: string, result: MemoryWriteResult): Response {
	if (typeof result === "object" && result !== null && "refused" in result) {
		return Response.json({ error: result.refused }, { status: 422 });
	}
	return historyResponse(repo, result);
}

/** The distinct repos of the runs, each with the factory its memory reads go to, or else the factory of its first run. */
function repoSources(
	runs: FactoryRun[],
	memoryFactory: (repo: string) => string | null,
): { repo: string; factory: string }[] {
	const firstRunFactory = new Map<string, string>();
	for (const run of runs) {
		if (run.repo !== undefined && !firstRunFactory.has(run.repo)) {
			firstRunFactory.set(run.repo, run.factory);
		}
	}
	return [...firstRunFactory].map(([repo, factory]) => ({
		repo,
		factory: memoryFactory(repo) ?? factory,
	}));
}

function memoryRepo(
	repo: string,
	factory: string,
	listing: HistoryAnswer<MemoryListing>,
): MemoryRepo {
	const { rows: _rows, ...summary } = memoryList(repo, factory, listing);
	return summary;
}

function memoryList(
	repo: string,
	factory: string,
	listing: HistoryAnswer<MemoryListing>,
): MemoryList {
	if (listing === null || listing === "not served") {
		return {
			repo,
			factory,
			rows: [],
			total: 0,
			counts: {},
			notServed: listing === "not served",
			unreachable: listing === null,
		};
	}
	return {
		repo,
		factory,
		rows: listing.memories.map((memory) => memoryRow(memory, listing.evidence)),
		total: listing.total,
		counts: listing.counts,
		notServed: false,
		unreachable: false,
	};
}

function historyResponse(
	repo: string,
	history: HistoryAnswer<MemoryHistory>,
): Response {
	if (history === "not served") {
		return Response.json(historyAnswer(repo, null, true));
	}
	if (history === null) {
		return Response.json(historyAnswer(repo, null, false), { status: 502 });
	}
	return Response.json(historyAnswer(repo, history, false));
}

function reviewAnswer({
	state,
	error = null,
	groups = [],
	progress = null,
}: Pick<MemoryReviewAnswer, "state"> &
	Partial<MemoryReviewAnswer>): MemoryReviewAnswer {
	return { state, error, groups, progress };
}

const inSearch = new Set(["unverified", "verified", "conflicting"]);

/** The duplicate findings of `job`, each as the rows of its memories that are still in search. A group with fewer than two such memories has nothing left to merge. */
function duplicateGroups(
	job: MemoryReviewJob,
	listed: HistoryAnswer<MemoryListing>,
): MemoryRow[][] {
	if (listed === null || listed === "not served") {
		return [];
	}
	const rows = new Map(
		listed.memories
			.filter((memory) => inSearch.has(memory.state))
			.map((memory) => [memory.id, memoryRow(memory, listed.evidence)]),
	);
	return job.findings
		.filter((finding) => finding.kind === "duplicate")
		.map((finding) => finding.memories.flatMap((id) => rows.get(id) ?? []))
		.filter((group) => group.length >= 2);
}
