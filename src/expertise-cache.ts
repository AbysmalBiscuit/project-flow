import {
	batchesMovedIn,
	type BatchMove,
	type BatchVerdicts,
	type CorrectionBody,
	correctionEvidence,
	emptyContent,
	type ExpertiseContent,
	expertiseContent,
	type ExpertiseGraph,
	type ExpertisePage,
	type ExpertiseWriteResult,
	mergeDecided,
	type MergeDecision,
	withCorrection,
	withdrawn,
} from "./expertise-page.ts";
import type { ExpertiseStore, StoredExpertise } from "./expertise-store.ts";
import { batchesPerCall } from "./factory-expertise.ts";
import type { FactoryReader } from "./ports.ts";

/** How long a read graph stays fresh. A page read after that reads the graph again. */
export const expertiseFreshMs = 15 * 60_000;

/** The outcome of a write: what the factory answered, or "no graph" when no graph is stored to write to. */
export type ExpertiseWrite<T> = ExpertiseWriteResult<T> | "no graph";

type LastRead = {
	notServed: boolean;
	refused: string | null;
	refusedBy: string | null;
	unreachable: boolean;
};

const answered: LastRead = {
	notServed: false,
	refused: null,
	refusedBy: null,
	unreachable: false,
};

/**
 * The stored expertise graph and its reads. A page read answers from the store at once, and starts
 * one read of the factories in the background when the graph is missing or older than
 * `expertiseFreshMs`. A write that the factory takes changes the stored graph in place.
 */
export function expertiseCache(deps: {
	store: ExpertiseStore;
	factories: Pick<
		FactoryReader,
		| "expertiseGraph"
		| "moveBatches"
		| "decideMerge"
		| "correctExpertise"
		| "withdrawExpertise"
	>;
	now: () => Date;
	author: () => string | null;
}) {
	let stored = deps.store.read();
	let content: ExpertiseContent =
		stored === null ? emptyContent : expertiseContent(stored.graph);
	let attemptedAt = stored === null ? null : Date.parse(stored.fetchedAt);
	let last = answered;
	let running: Promise<void> | null = null;

	const keep = (next: StoredExpertise) => {
		stored = next;
		content = expertiseContent(next.graph);
		deps.store.write(next);
	};

	const read = async () => {
		const answer = await deps.factories.expertiseGraph();
		if (answer === null) {
			last = { ...answered, unreachable: true };
		} else if (answer === "not served") {
			last = { ...answered, notServed: true };
		} else if ("graph" in answer) {
			keep({
				factory: answer.factory.name,
				url: answer.factory.url,
				fetchedAt: deps.now().toISOString(),
				graph: answer.graph,
			});
			last = answered;
		} else {
			last = {
				...answered,
				refused: answer.refused,
				refusedBy: answer.factory.name,
			};
		}
	};

	const refresh = (): void => {
		if (running !== null) {
			return;
		}
		attemptedAt = deps.now().getTime();
		running = read().finally(() => {
			running = null;
		});
	};

	const page = (): ExpertisePage => {
		if (
			attemptedAt === null ||
			deps.now().getTime() - attemptedAt >= expertiseFreshMs
		) {
			refresh();
		}
		return {
			...content,
			...last,
			factory: stored?.factory ?? null,
			fetchedAt: stored?.fetchedAt ?? null,
			refreshing: running !== null,
			author: deps.author(),
		};
	};

	const write = async <T>(
		send: (url: string) => Promise<ExpertiseWriteResult<T>>,
		patch: (graph: ExpertiseGraph, done: T) => ExpertiseGraph,
	): Promise<ExpertiseWrite<T>> => {
		const target = stored;
		if (target === null) {
			return "no graph";
		}
		const result = await send(target.url);
		if (result !== null && typeof result === "object" && "done" in result) {
			const current = stored ?? target;
			keep({ ...current, graph: patch(current.graph, result.done) });
		}
		return result;
	};

	return {
		page,
		refresh,
		/** The stored graph, or null when no factory served one yet. */
		graph: (): ExpertiseGraph | null => stored?.graph ?? null,
		/** Move the batches in calls of `batchesPerCall`. A failed call ends the move, and the stored graph keeps the moves of the calls before it. */
		moveBatches: async (
			verdicts: BatchVerdicts["verdicts"],
		): Promise<ExpertiseWrite<BatchMove[]>> => {
			const moved: BatchMove[] = [];
			for (let start = 0; start < verdicts.length; start += batchesPerCall) {
				const chunk = verdicts.slice(start, start + batchesPerCall);
				const result = await write(
					(url) => deps.factories.moveBatches(url, { verdicts: chunk }),
					batchesMovedIn,
				);
				if (
					result === null ||
					typeof result !== "object" ||
					!("done" in result)
				) {
					return result;
				}
				moved.push(...result.done);
			}
			return { done: moved };
		},
		decideMerge: async (id: string, decision: MergeDecision) => {
			const result = await write(
				(url) => deps.factories.decideMerge(url, id, decision),
				(graph) => mergeDecided(graph, id),
			);
			if (
				decision === "confirm" &&
				typeof result === "object" &&
				result !== null &&
				"done" in result
			) {
				refresh();
			}
			return result;
		},
		correct: (author: string, slackId: string, correction: CorrectionBody) =>
			write(
				(url) =>
					deps.factories.correctExpertise(url, {
						author,
						person: slackId,
						relation: correction.relation,
						topic: correction.topic,
						evidence_link: correctionEvidence,
					}),
				(graph, id) =>
					withCorrection(graph, {
						...correction,
						id,
						author,
						at: deps.now().toISOString(),
					}),
			),
		withdraw: (author: string, id: string) =>
			write(
				(url) => deps.factories.withdrawExpertise(url, { author, id }),
				(graph) => withdrawn(graph, id),
			),
	};
}

export type ExpertiseCache = ReturnType<typeof expertiseCache>;
