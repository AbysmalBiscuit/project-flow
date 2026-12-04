import type { Factory } from "./configuration.ts";
import {
	type BatchVerdict,
	emptyExpertise,
	expertiseGraph,
	type ExpertisePage,
	expertisePage,
	type ExpertiseWriteResult,
	type MergeDecision,
} from "./expertise-page.ts";
import { reader, Unreachable } from "./factory-http.ts";
import { levSender, reasonOf } from "./factory-run-actions.ts";
import type { Fetch } from "./fetch.ts";

type GraphRead =
	| { page: ExpertisePage; url: string }
	| { notServed: true }
	| { refused: string; factory: string }
	| null;

/** The expertise graph reads and writes, on the first reachable factory that serves the graph. */
export function factoryExpertiseReader(deps: {
	fetchImpl: Fetch;
	signal: AbortSignal;
	/** Each listed factory whose last check found it. */
	reachable: () => Factory[];
}) {
	const { fetchImpl, signal } = deps;
	let servedBy: string | null = null;

	const readOne = async (factory: Factory): Promise<GraphRead> => {
		try {
			const response = await reader(
				fetchImpl,
				factory.url,
				signal,
			)("/expertise/graph");
			if (response.status === 404) {
				return { notServed: true };
			}
			if (!response.ok) {
				const reason = await reasonOf(response);
				return reason === undefined
					? null
					: { refused: reason, factory: factory.name };
			}
			const parsed = expertiseGraph.safeParse(
				await response.json().catch(() => null),
			);
			return parsed.success
				? { page: expertisePage(parsed.data, factory.name), url: factory.url }
				: null;
		} catch (error) {
			if (error instanceof Unreachable) {
				return null;
			}
			throw error;
		}
	};

	const read = async (): Promise<ExpertisePage> => {
		const factories = deps.reachable();
		const answers = await Promise.all(factories.map(readOne));
		for (const answer of answers) {
			if (answer !== null && "page" in answer) {
				servedBy = answer.url;
				return answer.page;
			}
		}
		for (const answer of answers) {
			if (answer !== null && "refused" in answer) {
				return emptyExpertise(answer.factory, false, answer.refused);
			}
		}
		const notServed =
			answers.length > 0 &&
			answers.every((answer) => answer !== null && "notServed" in answer);
		return emptyExpertise(null, notServed, null);
	};

	const write = async (
		path: string,
		json: unknown,
	): Promise<ExpertiseWriteResult> => {
		if (servedBy === null) {
			await read();
		}
		if (servedBy === null) {
			return null;
		}
		try {
			const response = await reader(
				fetchImpl,
				servedBy,
				signal,
			)(path, { json });
			if (response.ok) {
				return "done";
			}
			const reason = await reasonOf(response);
			if (reason !== undefined) {
				return { refused: reason };
			}
			return response.status === 404 ? "not served" : null;
		} catch (error) {
			if (error instanceof Unreachable) {
				return null;
			}
			throw error;
		}
	};

	return {
		/** `GET /expertise/graph` of the first reachable factory that serves it. */
		expertise: read,
		/** `POST /expertise/batches/{batch}/{verdict}` of the factory that served the graph. */
		moveBatch: (batch: string, verdict: BatchVerdict) =>
			write(`/expertise/batches/${encodeURIComponent(batch)}/${verdict}`, {}),
		/** `POST /expertise/merges/{id}` of the factory that served the graph, as Lev. */
		decideMerge: (mergeId: string, decision: MergeDecision) =>
			write(`/expertise/merges/${encodeURIComponent(mergeId)}`, {
				decision,
				decider: levSender,
			}),
	};
}
