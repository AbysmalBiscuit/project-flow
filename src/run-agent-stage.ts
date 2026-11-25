import type { RunGraph } from "./domain.ts";
import { allStages, stageAt } from "./run-subgraphs.ts";

/** Each call of a child graph opens at one of these start nodes, which run no agent. */
export const startNodes: ReadonlySet<string> = new Set(["start", "Start"]);

/** The visits of each stage by path: the top-level visits, and the visits of each child graph stage. */
export function stageVisits(
	visits: Record<string, number>,
	graph: RunGraph | null,
): Record<string, number> {
	return {
		...visits,
		...Object.fromEntries(
			(graph?.nodes ?? [])
				.flatMap((node) =>
					node.child === undefined ? [] : allStages(node.child),
				)
				.filter((stage) => stage.visits > 0)
				.map((stage) => [stage.id, stage.visits]),
		),
	};
}

/** True when the stage at `path` records a transcript: an agent stage that calls no child graph. */
export function hasTranscript(graph: RunGraph, path: string): boolean {
	const stage = stageAt(graph, path);
	return stage?.kind === "codergen" && stage.child === undefined;
}

/**
 * The stage whose transcript a view of a run shows when it follows no live
 * stage. It is the stage where the run is or stopped, when that stage records
 * a transcript. Else it is the last finished stage that records one.
 *
 * `completedStages` names each finished stage by its path. With no graph, a run
 * that succeeded stopped at its exit, so it gives its last finished stage. Each
 * other run gives the stage where it is or stopped.
 */
export function lastAgentStage(run: {
	stage: string | null;
	completedStages: readonly string[];
	graph: RunGraph | null;
	succeeded: boolean;
}): string | null {
	const { stage, completedStages, graph, succeeded } = run;
	if (graph === null) {
		return (succeeded ? null : stage) ?? completedStages.at(-1) ?? null;
	}
	if (stage !== null && hasTranscript(graph, stage)) {
		return stage;
	}
	for (const id of completedStages.toReversed()) {
		const node = stageAt(graph, id);
		const last =
			node?.child === undefined
				? id
				: (node.child.nodes.findLast(
						(child) => child.visits > 0 && hasTranscript(graph, child.id),
					)?.id ?? id);
		if (hasTranscript(graph, last)) {
			return last;
		}
	}
	return null;
}
