import type { Factory } from "./configuration.ts";
import {
	batchesMoved,
	type BatchVerdicts,
	type ExpertiseGraph,
	expertiseGraph,
	type ExpertiseWriteResult,
	type MergeVerdict,
} from "./expertise-page.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { reader, TimedOut, Unreachable } from "./factory-http.ts";
import { levSender, reasonOf } from "./factory-run-actions.ts";
import type { Fetch } from "./fetch.ts";

/** A daemon reads the whole graph from its store, and a write checks or embeds topics, which take far longer than other factory requests. */
const expertiseLimitMs = 180_000;

/** The most batches that one daemon call moves, as the workcell CLI sends them, so that each call answers in time. */
export const batchesPerCall = 50;

/** The answer of one read of the graph: the graph and the factory that served it, the refusal, "not served" when every factory answered 404, or null when none answered. */
export type GraphRead =
	| { graph: ExpertiseGraph; factory: Factory }
	| { refused: string; factory: Factory }
	| "not served"
	| null;

type OneRead = GraphRead | "404";

/** The expertise graph reads and writes of the factories. */
export function factoryExpertiseReader(deps: {
	fetchImpl: Fetch;
	signal: AbortSignal;
	/** Each listed factory whose last check found it. */
	reachable: () => Factory[];
}) {
	const { fetchImpl, signal } = deps;

	const readOne = async (factory: Factory): Promise<OneRead> => {
		try {
			const response = await reader(
				fetchImpl,
				factory.url,
				signal,
				expertiseLimitMs,
			)("/expertise/graph");
			if (response.status === 404) {
				return "404";
			}
			if (!response.ok) {
				const reason = await reasonOf(response);
				return reason === undefined ? null : { refused: reason, factory };
			}
			const parsed = expertiseGraph.safeParse(
				await response.json().catch(() => null),
			);
			return parsed.success ? { graph: parsed.data, factory } : null;
		} catch (error) {
			if (error instanceof Unreachable) {
				return null;
			}
			throw error;
		}
	};

	const write = async <T>(
		url: string,
		path: string,
		json: unknown,
		answer: (body: unknown) => T | undefined,
	): Promise<ExpertiseWriteResult<T>> => {
		try {
			const response = await reader(
				fetchImpl,
				url,
				signal,
				expertiseLimitMs,
			)(path, { json });
			if (response.ok) {
				const done = answer(await response.json().catch(() => null));
				return done === undefined ? null : { done };
			}
			const reason = await reasonOf(response);
			if (reason !== undefined) {
				return { refused: reason };
			}
			return response.status === 404 ? "not served" : null;
		} catch (error) {
			if (error instanceof TimedOut) {
				return "timed out";
			}
			if (error instanceof Unreachable) {
				return null;
			}
			throw error;
		}
	};

	const accepted = () => true as const;

	return {
		/** `GET /expertise/graph` of each reachable factory: the first graph wins, then the first refusal. */
		expertiseGraph: async (): Promise<GraphRead> => {
			const answers = await Promise.all(deps.reachable().map(readOne));
			for (const answer of answers) {
				if (
					answer !== null &&
					typeof answer === "object" &&
					"graph" in answer
				) {
					return answer;
				}
			}
			for (const answer of answers) {
				if (answer !== null && typeof answer === "object") {
					return answer;
				}
			}
			return answers.length > 0 && answers.every((answer) => answer === "404")
				? "not served"
				: null;
		},
		/** `POST /expertise/batches` of the factory at `url`: the move of each batch. */
		moveBatches: (url: string, verdicts: BatchVerdicts) =>
			write(
				url,
				"/expertise/batches",
				verdicts,
				(body) => batchesMoved.safeParse(body).data?.batches,
			),
		/** `POST /expertise/merges/{id}` of the factory at `url`, as Lev. */
		decideMerge: async (
			url: string,
			mergeId: string,
			verdict: MergeVerdict,
		): Promise<ExpertiseWriteResult<true>> => {
			const result = await write(
				url,
				`/expertise/merges/${encodeURIComponent(mergeId)}`,
				{ ...verdict, decider: levSender },
				accepted,
			);
			const keptUnknown =
				result !== null &&
				typeof result === "object" &&
				"refused" in result &&
				result.refused.includes("unknown field `kept`");
			return keptUnknown ? { refused: expertiseCopy.cannotSwap } : result;
		},
		/** `POST /expertise/corrections` of the factory at `url`: the id of the pinned assertion. */
		correctExpertise: (
			url: string,
			correction: {
				author: string;
				person: string;
				relation: string;
				topic: string;
				evidence_link: string;
			},
		) =>
			write(url, "/expertise/corrections", correction, (body) =>
				typeof body === "object" &&
				body !== null &&
				"id" in body &&
				typeof body.id === "string"
					? body.id
					: undefined,
			),
		/** `POST /expertise/withdrawals` of the factory at `url`. */
		withdrawExpertise: (
			url: string,
			withdrawal: { author: string; id: string },
		) => write(url, "/expertise/withdrawals", withdrawal, accepted),
	};
}
