import { z } from "zod";

import type { RunGraph, RunStage } from "./domain.ts";
import { startNodes } from "./run-agent-stage.ts";
import {
	completedPaths,
	type RunPackage,
	withChildGraphs,
	withStates,
} from "./run-subgraphs.ts";

/** The `GET /runs/{id}/checkpoint` answer. */
export const checkpoint = z.object({
	current_node: z.string(),
	stack: z.array(z.object({ node: z.string() })).optional(),
	completed_nodes: z.array(z.string()).default([]),
	node_retries: z.record(z.string(), z.number()).default({}),
	visits: z.record(z.string(), z.number()).default({}),
	status: z.string().optional(),
	/** When the box wrote the checkpoint: the end of the last finished stage. */
	timestamp: z.string().optional(),
	context_values: z.record(z.string(), z.unknown()).default({}),
});

/** The current node path: the caller node of each child graph, then the current node. */
export function stagePath(answer: z.infer<typeof checkpoint>): string {
	return [
		...(answer.stack ?? []).map((frame) => frame.node),
		answer.current_node,
	]
		.filter((node) => node !== "")
		.join("/");
}

/** The `GET /runs/{id}/graph` answer: the frozen entry graph of the run's workflow. */
export const workflowGraph = z.object({
	name: z.string().optional(),
	nodes: z.array(
		z.object({
			id: z.string(),
			attrs: z
				.object({
					label: z.string().optional(),
					shape: z.string().optional(),
					prompt_file: z.string().optional(),
				})
				.default({}),
			handler: z.string().optional(),
		}),
	),
	edges: z.array(
		z.object({
			from: z.string(),
			to: z.string(),
			attrs: z
				.object({
					label: z.string().optional(),
					condition: z.string().optional(),
				})
				.default({}),
		}),
	),
});

/**
 * The child stages of each caller node, over all its calls. The checkpoint
 * lists the completed nodes of each graph in one list. An ended call adds its
 * completed nodes, then its caller node. A call closes at a caller node that
 * ends the list or that a successor of the caller follows, because a child
 * graph can have a node of the same name. The live call of the outer child
 * graph runs from its start node to the end of the list, then its current node.
 */
function callStages(
	graph: z.infer<typeof workflowGraph>,
	answer: z.infer<typeof checkpoint>,
	callers: ReadonlySet<string>,
	failed: boolean,
): Map<string, RunStage[]> {
	const successors = new Map<string, Set<string>>();
	for (const edge of graph.edges) {
		successors.set(
			edge.from,
			(successors.get(edge.from) ?? new Set()).add(edge.to),
		);
	}
	const stages = new Map<string, RunStage[]>();
	const add = (caller: string, nodes: string[]) => {
		const known = stages.get(caller) ?? [];
		for (const node of nodes) {
			const id = `${caller}/${node}`;
			const seen = known.find((stage) => stage.id === id);
			if (seen === undefined) {
				known.push({
					id,
					label: node,
					state: "completed",
					visits: 1,
					retries: 0,
				});
			} else {
				seen.visits += 1;
			}
		}
		stages.set(caller, known);
	};
	const nodes = answer.completed_nodes;
	const stack = answer.stack ?? [];
	const starts = nodes.flatMap((node, index) =>
		startNodes.has(node) ? [index] : [],
	);
	const liveFrom =
		stack.length === 0
			? nodes.length
			: (starts.at(-stack.length) ?? nodes.length);
	const ended = nodes.slice(0, liveFrom);
	let from: number | undefined;
	ended.forEach((node, index) => {
		if (from === undefined) {
			from = index > 0 && startNodes.has(node) ? index : undefined;
			return;
		}
		const next = ended[index + 1];
		if (
			callers.has(node) &&
			(next === undefined || successors.get(node)?.has(next))
		) {
			add(node, ended.slice(from, index));
			from = undefined;
		}
	});
	const caller = stack[0]?.node;
	if (caller !== undefined) {
		const current = stack[1]?.node ?? answer.current_node;
		const to = stack.length === 1 ? undefined : starts.at(1 - stack.length);
		add(caller, [...nodes.slice(liveFrom, to), current]);
		const live = stages
			.get(caller)
			?.find((stage) => stage.id === `${caller}/${current}`);
		if (live !== undefined) {
			live.state = failed ? "failed" : "current";
		}
	}
	return stages;
}

/**
 * The graph of a run with the checkpoint state of each top-level node. A child
 * graph runs inside its caller node, so the caller node is the current one.
 */
function runGraph(
	graph: z.infer<typeof workflowGraph>,
	answer: z.infer<typeof checkpoint>,
): RunGraph {
	const current = stagePath(answer).split("/")[0];
	const completed = new Set(answer.completed_nodes);
	const failed = answer.status === "fail";
	const callers = new Set(
		graph.nodes
			.filter((node) => (node.attrs.prompt_file ?? "").trim() !== "")
			.map((node) => node.id),
	);
	const children = callStages(graph, answer, callers, failed);
	return {
		nodes: graph.nodes.map((node) => {
			const calls = callers.has(node.id);
			return {
				id: node.id,
				label: node.attrs.label ?? node.id,
				shape: node.attrs.shape ?? "box",
				kind: node.handler ?? "codergen",
				state:
					node.id === current
						? failed
							? "failed"
							: "current"
						: completed.has(node.id)
							? "completed"
							: "ahead",
				visits: answer.visits[node.id] ?? 0,
				retries: answer.node_retries[node.id] ?? 0,
				...(calls
					? {
							child: {
								nodes: (children.get(node.id) ?? []).map((stage) => ({
									...stage,
									shape: "box",
									kind: startNodes.has(stage.label) ? "start" : "codergen",
								})),
								edges: [],
							},
						}
					: {}),
			};
		}),
		edges: graph.edges.map((edge) => ({
			from: edge.from,
			to: edge.to,
			...(edge.attrs.label === undefined ? {} : { label: edge.attrs.label }),
			...(edge.attrs.condition === undefined
				? {}
				: { condition: edge.attrs.condition }),
		})),
	};
}

/** What is live in a run: the path of each running stage, and of each stage that the run history holds as completed. */
export type LiveStages = { running: string[]; ended: ReadonlySet<string> };

/**
 * The graph of a run with its child graphs from the package that it loaded,
 * and the path of each completed stage. With no package, or a package that
 * lacks the graph of an open call, the checkpoint alone gives the child stages.
 */
export function shownGraph(
	graph: z.infer<typeof workflowGraph>,
	answer: z.infer<typeof checkpoint>,
	loaded: RunPackage | null,
	live: LiveStages,
): { graph: RunGraph; completed: string[] } {
	const recorded = runGraph(graph, answer);
	const progress = {
		completed: answer.completed_nodes,
		stack: (answer.stack ?? []).map((frame) => frame.node),
		current: stagePath(answer),
		failed: answer.status === "fail",
		...live,
	};
	const paths = loaded === null ? null : completedPaths(loaded, progress);
	return loaded === null || paths === null
		? { graph: recorded, completed: answer.completed_nodes }
		: {
				graph: withStates(withChildGraphs(recorded, loaded), progress, paths),
				completed: paths,
			};
}
