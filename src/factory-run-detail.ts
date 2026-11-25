import { z } from "zod";

import type {
	FactoryRun,
	RunAgent,
	RunCheckpoint,
	RunDetail,
	RunEvent,
	RunUsage,
} from "./domain.ts";
import {
	body,
	NotServed,
	type Read,
	reader,
	Unreachable,
} from "./factory-http.ts";
import {
	checkpoint,
	type LiveStages,
	shownGraph,
	stagePath,
	workflowGraph,
} from "./factory-run-graph.ts";
import { isLive, type ReadRun, type StatusRows } from "./factory-run-rows.ts";
import type { SourceRead } from "./factory-run-source.ts";
import type { Fetch } from "./fetch.ts";
import { resumableRunStatusKinds } from "./kinds.ts";
import { lastAgentStage, stageVisits } from "./run-agent-stage.ts";
import type { RunPackage } from "./run-subgraphs.ts";
import { type RecordedTurn, runUsage } from "./run-usage.ts";
import { parsedSource } from "./workflow-dot.ts";

export type CheckpointRead = RunCheckpoint | "missing" | "not served";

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
