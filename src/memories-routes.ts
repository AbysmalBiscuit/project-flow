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
	memoryRow,
	memoryStanceBody,
	type MemoryWriteResult,
	mergeBody,
	supersedeBody,
} from "./memories-page.ts";
import type { FactoryReader } from "./ports.ts";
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
	>;
};

/** The routes of the Memories tab: the memories of each repo, and the history, votes and corrections of one memory. */
export function memoriesRoutes(options: MemoriesRouteOptions) {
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
			GET: async (request) => {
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
			POST: async (request) => {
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
