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
	type MergeDecisions,
	withCorrection,
	withdrawn,
} from "./expertise-page.ts";
import type { ExpertiseStore, StoredExpertise } from "./expertise-store.ts";
import { batchesPerCall } from "./factory-expertise.ts";
import type { FactoryReader } from "./ports.ts";

/** How long a read graph stays fresh. A page read after that reads the graph again. */
export const expertiseFreshMs = 15 * 60_000;

/** What became of one merge decision: "not sent" follows a decision that no factory answered. */
export type MergeOutcome = {
	id: string;
	result:
		"decided" | { refused: string } | "no answer" | "timed out" | "not sent";
};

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
	let writes = 0;

	const keep = (next: StoredExpertise) => {
		stored = next;
		content = expertiseContent(next.graph);
		deps.store.write(next);
	};

	const read = async () => {
		// A graph that the daemon read before a write lacks that write.
		let before: number;
		let answer: Awaited<ReturnType<typeof deps.factories.expertiseGraph>>;
		do {
			before = writes;
			answer = await deps.factories.expertiseGraph();
		} while (writes !== before);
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
		if (result === null || result === "timed out") {
			writes += 1;
			refresh();
		} else if (typeof result === "object" && "done" in result) {
			writes += 1;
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
		/** Decide the proposals one at a time, since a confirm can remove a topic that a later proposal names. A refusal does not stop the proposals after it, and a factory that does not answer does. */
		decideMerges: async (
			decisions: MergeDecisions,
		): Promise<ExpertiseWrite<MergeOutcome[]>> => {
			const outcomes: MergeOutcome[] = [];
			let confirmed = false;
			let silent = false;
			for (const { id, ...verdict } of decisions) {
				if (silent) {
					outcomes.push({ id, result: "not sent" });
					continue;
				}
				const result = await write(
					(url) => deps.factories.decideMerge(url, id, verdict),
					(graph) => mergeDecided(graph, id),
				);
				if (result === "no graph" || result === "not served") {
					return result;
				}
				if (result === null || result === "timed out") {
					silent = true;
					outcomes.push({ id, result: result ?? "no answer" });
				} else if ("refused" in result) {
					outcomes.push({ id, result });
				} else {
					confirmed ||= verdict.decision === "confirm";
					outcomes.push({ id, result: "decided" });
				}
			}
			if (confirmed) {
				refresh();
			}
			return { done: outcomes };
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
