import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
	batchesMoved,
	type BatchVerdicts,
	type CorrectionBody,
	type MergeDecisions,
	mergesDecided,
} from "./expertise-page.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { pageQuery } from "./queries-page.ts";

async function postExpertise(path: string, body: unknown): Promise<unknown> {
	const response = await fetch(path, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});
	if (!response.ok) {
		const reply = (await response.json().catch(() => null)) as {
			error?: string;
		} | null;
		throw new Error(reply?.error ?? expertiseCopy.writeFailed);
	}
	return response.json();
}

/** Read the page and every assertion list again, since a write changes the stored graph. */
function useReadAgain() {
	const queries = useQueryClient();
	return () =>
		queries.invalidateQueries({ queryKey: pageQuery.expertise.queryKey });
}

/** Release or discard batches in review, in one call: the move of each batch. */
export function useBatchVerdicts() {
	const readAgain = useReadAgain();
	return useMutation({
		mutationFn: async (verdicts: BatchVerdicts["verdicts"]) =>
			batchesMoved.parse(
				await postExpertise("/api/expertise/batches", { verdicts }),
			).batches,
		// The calls before a failed one moved their batches.
		onSettled: readAgain,
	});
}

/** Confirm or reject merge proposals, in one call: why each proposal has no decision, or null. */
export function useMergeDecisions() {
	const readAgain = useReadAgain();
	return useMutation({
		mutationFn: async (decisions: MergeDecisions) =>
			mergesDecided.parse(
				await postExpertise("/api/expertise/merges", { decisions }),
			).merges,
		onSettled: readAgain,
	});
}

/** Pin how a person relates to a topic, as the Slack member of the settings. */
export function useCorrection() {
	const readAgain = useReadAgain();
	return useMutation({
		mutationFn: (correction: CorrectionBody) =>
			postExpertise("/api/expertise/corrections", correction),
		onSuccess: readAgain,
	});
}

/** Withdraw an assertion, as the Slack member of the settings. */
export function useWithdrawal() {
	const readAgain = useReadAgain();
	return useMutation({
		mutationFn: (id: string) =>
			postExpertise(
				`/api/expertise/assertions/${encodeURIComponent(id)}/withdraw`,
				{},
			),
		onSuccess: readAgain,
	});
}

/** Start a read of the graph, and read the page until the read ends. */
export function useExpertiseRefresh() {
	const readAgain = useReadAgain();
	return useMutation({
		mutationFn: () => postExpertise("/api/expertise/refresh", {}),
		onSuccess: readAgain,
	});
}
