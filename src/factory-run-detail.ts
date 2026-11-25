import { z } from "zod";

import type {
	FactoryRun,
	RunAgent,
	RunCheckpoint,
	RunDetail,
	RunEvent,
	RunGraph,
	RunStage,
	RunUsage,
} from "./domain.ts";
import {
	body,
	NotServed,
	type Read,
	reader,
	Unreachable,
} from "./factory-http.ts";
import { isLive, type ReadRun, type StatusRows } from "./factory-run-rows.ts";
import type { SourceRead } from "./factory-run-source.ts";
import type { Fetch } from "./fetch.ts";
import { resumableRunStatusKinds } from "./kinds.ts";
import { lastAgentStage, stageVisits, startNodes } from "./run-agent-stage.ts";
import {
	completedPaths,
	type RunPackage,
	withChildGraphs,
	withStates,
} from "./run-subgraphs.ts";
import { type RecordedTurn, runUsage } from "./run-usage.ts";
import { parsedSource } from "./workflow-dot.ts";

export type CheckpointRead = RunCheckpoint | "missing" | "not served";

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

/** `GET /runs/{id}/turns`: one summary for each finished agent turn of the run. */
const turns = z.object({
	turns: z.array(
		z.object({
			node_path: z.string(),
			tools: z.record(z.string(), z.number()),
			tokens: z.object({ input: z.number(), output: z.number() }),
			cost_usd: z.number(),
			duration_s: z.number(),
			/** Empty or absent when the factory recorded the turn before it named the harness and model. */
			harness: z.string().optional(),
			model: z.string().optional(),
		}),
	),
});

/** The live counters of each worker of a run, by node path. */
const workers = z.object({
	workers: z.record(
		z.string(),
		z.object({
			current_tool: z.string(),
			last_message: z.string(),
			turn: z.enum(["running", "ended"]),
		}),
	),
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
const workflowGraph = z.object({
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
type LiveStages = { running: string[]; ended: ReadonlySet<string> };

/**
 * The graph of a run with its child graphs from the package that it loaded,
 * and the path of each completed stage. With no package, or a package that
 * lacks the graph of an open call, the checkpoint alone gives the child stages.
 */
function shownGraph(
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

/** `GET /runs/{id}/turns`. Throws `NotServed` on 404 and `Unreachable` on a failed read. */
export async function turnsOf(read: Read, id: string): Promise<RecordedTurn[]> {
	const listed = await body(
		await read(`/runs/${encodeURIComponent(id)}/turns`),
		turns,
	);
	return listed.turns.map((turn) => ({
		nodePath: turn.node_path,
		harness: turn.harness || null,
		model: turn.model || null,
		usage: {
			inputTokens: turn.tokens.input,
			outputTokens: turn.tokens.output,
			costUsd: turn.cost_usd,
			durationS: turn.duration_s,
			tools: turn.tools,
		},
	}));
}

/** The usage of a run from its recorded turns. A factory that gives no turns leaves it unknown. */
async function usageOf(
	read: Read,
	id: string,
): Promise<RunUsage | "not served" | null> {
	try {
		return runUsage(await turnsOf(read, id));
	} catch (error) {
		if (error instanceof NotServed) {
			return "not served";
		}
		if (!(error instanceof Unreachable)) {
			throw error;
		}
		return null;
	}
}

/** The reads of one run's detail from the factory row that gives the run its status. */
export function runDetailReader(deps: {
	fetchImpl: Fetch;
	signal: AbortSignal;
	statusRowOf: (runId: string) => StatusRows<ReadRun>;
	runs: () => FactoryRun[];
	stages: ReadonlyMap<string, string>;
	runningStages: ReadonlyMap<string, ReadonlySet<string>>;
	completedStages: (runId: string) => string[];
	source: (runId: string) => Promise<SourceRead>;
	lastEvents: ReadonlyMap<string, RunEvent>;
}) {
	const {
		fetchImpl,
		signal,
		statusRowOf,
		runs,
		stages,
		runningStages,
		completedStages,
		source,
		lastEvents,
	} = deps;
	/** A run keeps the package that it loaded, so the first good read stays. */
	const packages = new Map<string, RunPackage>();
	const packageOf = async (runId: string): Promise<RunPackage | null> => {
		const known = packages.get(runId);
		if (known !== undefined) {
			return known;
		}
		const read = await source(runId);
		if (typeof read === "string") {
			return null;
		}
		try {
			const loaded = { entry: read.entry, graphs: parsedSource(read) };
			packages.set(runId, loaded);
			return loaded;
		} catch {
			// A graph file that does not parse leaves the graph as the checkpoint records it.
			return null;
		}
	};
	const liveStages = async (runId: string): Promise<LiveStages> => {
		const agents = (await runAgents(runId)) ?? [];
		const { row } = statusRowOf(runId);
		return row === undefined || !isLive(row.run.statusKind)
			? { running: [], ended: new Set() }
			: {
					running: [
						...new Set([
							...(runningStages.get(runId) ?? []),
							...agents
								.filter((agent) => agent.turn === "running")
								.map((agent) => agent.stage),
						]),
					],
					ended: new Set(completedStages(runId)),
				};
	};
	/** A run's workflow graph does not change while it runs, so the first good read stays. */
	const graphs = new Map<string, z.infer<typeof workflowGraph>>();
	const graphOf = async (
		read: Read,
		runId: string,
	): Promise<z.infer<typeof workflowGraph> | null> => {
		const known = graphs.get(runId);
		if (known !== undefined) {
			return known;
		}
		try {
			const graph = await body(
				await read(`/runs/${encodeURIComponent(runId)}/graph`),
				workflowGraph,
			);
			graphs.set(runId, graph);
			return graph;
		} catch (error) {
			if (!(error instanceof Unreachable)) {
				throw error;
			}
			return null;
		}
	};
	const runCheckpoint = async (runId: string): Promise<CheckpointRead> => {
		const { row } = statusRowOf(runId);
		if (row === undefined) {
			return "missing";
		}
		const read = reader(fetchImpl, row.url, signal);
		const usage = usageOf(read, runId);
		try {
			const [answer, graph, loaded, live] = await Promise.all([
				read(`/runs/${encodeURIComponent(runId)}/checkpoint`).then((response) =>
					body(response, checkpoint),
				),
				graphOf(read, runId),
				packageOf(runId),
				liveStages(runId),
			]);
			const path = stagePath(answer);
			const stage = path === "" ? null : path;
			const shown =
				graph === null ? null : shownGraph(graph, answer, loaded, live);
			const used = await usage;
			return {
				stage,
				lastAgentStage: lastAgentStage({
					stage,
					completedStages: shown?.completed ?? answer.completed_nodes,
					graph: shown?.graph ?? null,
					succeeded: answer.status === "success",
				}),
				completedStages: answer.completed_nodes,
				retries: answer.node_retries,
				visits: stageVisits(answer.visits, shown?.graph ?? null),
				context: answer.context_values,
				...(used === null
					? {}
					: used === "not served"
						? { usageNotServed: true }
						: { usage: used }),
				graph: shown?.graph ?? null,
			};
		} catch (error) {
			if (error instanceof NotServed) {
				return "not served";
			}
			if (!(error instanceof Unreachable)) {
				throw error;
			}
			return "missing";
		}
	};
	const runDetail = (runId: string): RunDetail | null => {
		const run = runs().find((run) => run.id === runId);
		const { row } = statusRowOf(runId);
		if (run === undefined || row === undefined) {
			return null;
		}
		const workflow = graphs.get(runId)?.name;
		const lastEvent = lastEvents.get(runId);
		return {
			...run,
			...(workflow === undefined ? {} : { workflow }),
			...(lastEvent === undefined ? {} : { lastEvent }),
			...(resumableRunStatusKinds.some((kind) => kind === run.statusKind)
				? { resumable: true }
				: {}),
		};
	};
	const readingWorkflows = new Set<string>();
	const readWorkflow = async (runId: string): Promise<boolean> => {
		const { row } = statusRowOf(runId);
		if (
			row === undefined ||
			graphs.get(runId)?.name !== undefined ||
			readingWorkflows.has(runId)
		) {
			return false;
		}
		readingWorkflows.add(runId);
		try {
			const graph = await graphOf(reader(fetchImpl, row.url, signal), runId);
			return graph?.name !== undefined;
		} finally {
			readingWorkflows.delete(runId);
		}
	};
	const runAgents = async (runId: string): Promise<RunAgent[] | null> => {
		const { row } = statusRowOf(runId);
		if (row === undefined) {
			return null;
		}
		if (!isLive(row.run.statusKind)) {
			return [];
		}
		const read = reader(fetchImpl, row.url, signal);
		try {
			const answer = await body(
				await read(`/runs/${encodeURIComponent(runId)}/workers`),
				workers,
			);
			const stage = stages.get(runId);
			return Object.entries(answer.workers)
				.filter(([path, worker]) => worker.turn === "running" || path === stage)
				.map(([path, worker]) => ({
					stage: path,
					tool: worker.current_tool === "" ? null : worker.current_tool,
					lastMessage: worker.last_message === "" ? null : worker.last_message,
					turn: worker.turn,
				}));
		} catch (error) {
			if (!(error instanceof Unreachable)) {
				throw error;
			}
			return [];
		}
	};
	return {
		checkpoint: runCheckpoint,
		run: runDetail,
		readWorkflow,
		agents: runAgents,
	};
}
