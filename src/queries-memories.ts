import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
	MemoryCorrectionRequest,
	MemoryHistoryAnswer,
	MemoryStance,
	MemorySynthesisAnswer,
	MergeBody,
} from "./memories-page.ts";
import { memoriesCopy } from "./memories-terms.ts";
import { fetchJson } from "./queries-client.ts";
import { pageQuery } from "./queries-page.ts";
import { memoriesPath, memoryPath } from "./queries-shapes.ts";

async function postMemory(
	path: string,
	body: unknown,
	failed: string,
): Promise<MemoryHistoryAnswer> {
	const response = await fetch(path, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});
	if (!response.ok) {
		const reply = (await response.json().catch(() => null)) as {
			error?: string;
		} | null;
		throw new Error(reply?.error ?? failed);
	}
	return (await response.json()) as MemoryHistoryAnswer;
}

function useStoreMemoryAnswer(repo: string) {
	const queries = useQueryClient();
	return (answer: MemoryHistoryAnswer) => {
		if (answer.memory !== null) {
			queries.setQueryData(
				pageQuery.memory(repo, answer.memory.id).queryKey,
				answer,
			);
		}
		void queries.invalidateQueries({ queryKey: ["memories"] });
	};
}

export function useMemoryVote(repo: string, memoryId: string) {
	const storeAnswer = useStoreMemoryAnswer(repo);
	return useMutation({
		mutationFn: (stance: MemoryStance) =>
			postMemory(
				`${memoryPath(repo, memoryId)}/votes`,
				{ stance },
				memoriesCopy.voteFailed,
			),
		onSuccess: storeAnswer,
	});
}

export function useMemoryCorrection(repo: string, memoryId: string) {
	const storeAnswer = useStoreMemoryAnswer(repo);
	return useMutation({
		mutationFn: (request: MemoryCorrectionRequest) =>
			postMemory(
				`${memoryPath(repo, memoryId)}/${request.correction}`,
				request.correction === "supersede"
					? { text: request.text, evidence: request.evidence }
					: {},
				memoriesCopy.correctionFailed,
			),
		onSuccess: storeAnswer,
	});
}

/** One vote or correction that a selection applies to each of its memories. */
export type MemoryBulkAction =
	| { kind: "vote"; stance: MemoryStance }
	| { kind: "correct"; correction: "suppress" | "restore" };

/** Applies one action to several memories, and fails with a count when some do not reach the factory. */
export function useMemoryBulk(repo: string) {
	const storeAnswer = useStoreMemoryAnswer(repo);
	return useMutation({
		mutationFn: async ({
			ids,
			action,
		}: {
			ids: readonly string[];
			action: MemoryBulkAction;
		}) => {
			const results = await Promise.allSettled(
				ids.map((id) =>
					action.kind === "vote"
						? postMemory(
								`${memoryPath(repo, id)}/votes`,
								{ stance: action.stance },
								memoriesCopy.voteFailed,
							)
						: postMemory(
								`${memoryPath(repo, id)}/${action.correction}`,
								{},
								memoriesCopy.correctionFailed,
							),
				),
			);
			for (const result of results) {
				if (result.status === "fulfilled") {
					storeAnswer(result.value);
				}
			}
			const failed = results.filter((result) => result.status === "rejected");
			if (failed.length > 0) {
				throw new Error(memoriesCopy.bulkFailed(failed.length, ids.length));
			}
		},
	});
}

/** Starts a duplicates-only review of `repo`, and reads its newest review again. */
export function useMemoryReviewStart(repo: string) {
	const queries = useQueryClient();
	return useMutation({
		mutationFn: async () => {
			const response = await fetch(`${memoriesPath(repo)}/reviews`, {
				method: "POST",
			});
			if (!response.ok) {
				const reply = (await response.json().catch(() => null)) as {
					error?: string;
				} | null;
				throw new Error(reply?.error ?? memoriesCopy.reviewFailed);
			}
		},
		onSuccess: () =>
			queries.invalidateQueries({
				queryKey: pageQuery.memoryReview(repo).queryKey,
			}),
	});
}

export function useMemoryMerge(repo: string) {
	const storeAnswer = useStoreMemoryAnswer(repo);
	return useMutation({
		mutationFn: (merge: MergeBody) =>
			postMemory(
				`${memoriesPath(repo)}/merges`,
				merge,
				memoriesCopy.mergeFailed,
			),
		onSuccess: storeAnswer,
	});
}

/** Starts an agent synthesis of `memories` in `repo`, and reads the synthesis until it ends. */
export function useMemorySynthesis(repo: string) {
	const start = useMutation({
		mutationFn: async (memories: readonly string[]): Promise<string> => {
			const response = await fetch(`${memoriesPath(repo)}/syntheses`, {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ memories }),
			});
			const reply = (await response.json().catch(() => null)) as {
				id?: string;
				error?: string;
			} | null;
			if (!response.ok || reply?.id === undefined) {
				throw new Error(reply?.error ?? memoriesCopy.synthesisFailed);
			}
			return reply.id;
		},
	});
	const id = start.data;
	const synthesis = useQuery({
		queryKey: ["memory-synthesis", repo, id],
		queryFn: () =>
			fetchJson<MemorySynthesisAnswer>(
				`${memoriesPath(repo)}/syntheses/${encodeURIComponent(id ?? "")}`,
			),
		enabled: id !== undefined,
		refetchInterval: (query) =>
			query.state.data?.state === "running" ? 2000 : false,
	});
	const answer = id === undefined ? undefined : synthesis.data;
	return {
		start: (memories: readonly string[]) => start.mutate(memories),
		reset: start.reset,
		running: start.isPending || answer?.state === "running",
		answer,
		error:
			start.error?.message ??
			(answer?.state === "failed"
				? (answer.error ?? memoriesCopy.synthesisFailed)
				: null),
	};
}
