import type { RunGraph, RunGraphNode } from "./domain.ts";
import type { CallingGraph } from "./workflow-dot.ts";

/** The graphs of the package that a run loaded, by path, and the path of its entry graph. */
export type RunPackage = {
	entry: string;
	graphs: ReadonlyMap<string, CallingGraph>;
};

/** Where a run is, as its factory reports it. */
export type RunProgress = {
	/** The completed nodes of all graphs, in one list, in the order that they ended. */
	completed: readonly string[];
	/** The caller node of each open call, the outer call first. */
	stack: readonly string[];
	/** The path of the node where the run is or stopped. */
	current: string;
	failed: boolean;
	/** The path of each stage that runs now. Empty when the factory gives none. */
	running: readonly string[];
	/** The path of each stage that the run history holds as completed. */
	ended: ReadonlySet<string>;
};

type Scope = {
	ids: ReadonlySet<string>;
	starts: ReadonlySet<string>;
	calls: ReadonlyMap<string, string>;
};

const scopeOf = ({ graph, calls }: CallingGraph): Scope => ({
	ids: new Set(graph.nodes.map((node) => node.id)),
	starts: new Set(
		graph.nodes.flatMap((node) => (node.kind === "start" ? [node.id] : [])),
	),
	calls: new Map(calls.map((call) => [call.stage, call.graph])),
});

/**
 * The full path of each completed stage, in the order that they ended. Null
 * when the package lacks the graph of an open call.
 *
 * A call lists its start node, its nodes, then its caller node. So the walk
 * reads the list backwards: a caller node opens its child graph, and the start
 * node of the child graph closes it.
 */
export function completedPaths(
	{ entry, graphs }: RunPackage,
	{ completed, stack }: Pick<RunProgress, "completed" | "stack">,
): string[] | null {
	const scopes = new Map(
		[...graphs].map(([name, graph]) => [name, scopeOf(graph)]),
	);
	type Walked = { paths: string[]; at: number };

	/** The walk of the ended calls of `caller` that end at `end`. An interrupted call has no caller node after it. */
	const walkCalls = (
		scope: Scope,
		caller: string,
		prefix: string,
		end: number,
	): Walked => {
		const child = scopes.get(scope.calls.get(caller) ?? "");
		const paths: string[] = [];
		let at = end;
		while (child !== undefined) {
			const call = walk(child, `${prefix}${caller}/`, at, true);
			if (call === null) {
				break;
			}
			paths.push(...call.paths);
			at = call.at;
			if (at === 0 || scope.ids.has(completed[at - 1] ?? "")) {
				break;
			}
		}
		return { paths, at };
	};

	/** A `strict` walk is null when it meets a node of another graph, or no start node. */
	const walk = (
		scope: Scope,
		prefix: string,
		end: number,
		strict: boolean,
		isEntry = false,
	): Walked | null => {
		const paths: string[] = [];
		let at = end;
		while (at > 0) {
			const node = completed[at - 1] ?? "";
			at -= 1;
			if (!scope.ids.has(node)) {
				if (strict) {
					return null;
				}
				continue;
			}
			paths.push(`${prefix}${node}`);
			if (scope.starts.has(node) && !isEntry) {
				return { paths, at };
			}
			const calls = walkCalls(scope, node, prefix, at);
			paths.push(...calls.paths);
			at = calls.at;
		}
		return strict ? null : { paths, at };
	};

	const open: { scope: Scope; prefix: string }[] = [];
	let scope = scopes.get(entry);
	let prefix = "";
	for (const caller of [...stack, null]) {
		if (scope === undefined) {
			return null;
		}
		open.push({ scope, prefix });
		if (caller !== null) {
			scope = scopes.get(scope.calls.get(caller) ?? "");
			prefix = `${prefix}${caller}/`;
		}
	}
	const paths: string[] = [];
	let at = completed.length;
	for (let depth = open.length - 1; depth >= 0; depth -= 1) {
		const level = open[depth];
		if (level === undefined) {
			continue;
		}
		const caller = stack[depth];
		if (
			caller !== undefined &&
			at > 0 &&
			!level.scope.ids.has(completed[at - 1] ?? "")
		) {
			const calls = walkCalls(level.scope, caller, level.prefix, at);
			paths.push(...calls.paths);
			at = calls.at;
		}
		const last = completed[at - 1] ?? "";
		// The last stage belongs to another graph when an open call has ended no stage yet.
		const walked =
			depth > 0 && !level.scope.ids.has(last)
				? null
				: walk(level.scope, level.prefix, at, false, depth === 0);
		paths.push(...(walked?.paths ?? []));
		at = walked?.at ?? at;
	}
	return paths.toReversed();
}

const copyMark = /_\d+$/;

/** The path of the stage that `path` names, and the copy of that stage when `path` names one. */
function stageOf(
	path: string,
	ids: ReadonlySet<string>,
): { stage: string; copy: string | null } | null {
	if (ids.has(path)) {
		return { stage: path, copy: null };
	}
	const stage = path.replace(copyMark, "");
	return stage !== path && ids.has(stage)
		? { stage, copy: path.slice(path.lastIndexOf("/") + 1) }
		: null;
}

/** Each stage of a graph, with the stages of its child graphs, each caller before its child graph. */
export function allStages(graph: RunGraph): RunGraphNode[] {
	return graph.nodes.flatMap((node) => [
		node,
		...(node.child === undefined ? [] : allStages(node.child)),
	]);
}

/** The stage at `path` in the graph or in one of its child graphs. */
export function stageAt(
	graph: RunGraph,
	path: string,
): RunGraphNode | undefined {
	return allStages(graph).find((node) => node.id === path);
}

/** The child graph that `caller` calls, with the full path of each stage. A graph that calls itself stops at its second call. */
function childGraph(
	name: string,
	prefix: string,
	graphs: RunPackage["graphs"],
	above: readonly string[],
): RunGraph {
	const found = graphs.get(name);
	const calls = new Map(
		(found?.calls ?? []).map((call) => [call.stage, call.graph]),
	);
	const inside = [...above, name];
	return {
		nodes: (found?.graph.nodes ?? []).map((node) => {
			const id = `${prefix}${node.id}`;
			const call = calls.get(node.id);
			return {
				...node,
				id,
				...(call === undefined || !graphs.has(call) || inside.includes(call)
					? {}
					: { child: childGraph(call, `${id}/`, graphs, inside) }),
			};
		}),
		edges: (found?.graph.edges ?? []).map((edge) => ({
			...edge,
			from: `${prefix}${edge.from}`,
			to: `${prefix}${edge.to}`,
		})),
	};
}

/** The graph with the child graph of each caller that the package holds. */
export function withChildGraphs(
	graph: RunGraph,
	{ entry, graphs }: RunPackage,
): RunGraph {
	const calls = new Map(
		(graphs.get(entry)?.calls ?? []).map((call) => [call.stage, call.graph]),
	);
	return {
		...graph,
		nodes: graph.nodes.map((node) => {
			const call = calls.get(node.id);
			return call === undefined || !graphs.has(call) || call === entry
				? node
				: { ...node, child: childGraph(call, `${node.id}/`, graphs, [entry]) };
		}),
	};
}

/**
 * The graph with the state of each stage. The running stages win over the
 * checkpoint, which a run writes only after a stage ends and never inside a
 * fan-out. A stage that holds a running stage is current too. `paths` gives the
 * visits of each child graph stage.
 */
export function withStates(
	graph: RunGraph,
	progress: RunProgress,
	paths: readonly string[],
): RunGraph {
	const ids = new Set(allStages(graph).map((node) => node.id));
	const running = progress.failed
		? []
		: progress.running.flatMap((path) => stageOf(path, ids) ?? []);
	const at =
		running.length === 0
			? [progress.current]
			: running.map(({ stage }) => stage);
	const holds = (id: string) =>
		at.some((path) => path === id || path.startsWith(`${id}/`));
	const visits = new Map<string, number>();
	for (const path of paths) {
		visits.set(path, (visits.get(path) ?? 0) + 1);
	}
	const stated = (inner: RunGraph, top: boolean): RunGraph => ({
		...inner,
		nodes: inner.nodes.map((node) => {
			const copies = running.flatMap(({ stage, copy }) =>
				stage === node.id && copy !== null ? [copy] : [],
			);
			const count = top ? node.visits : (visits.get(node.id) ?? 0);
			const here = holds(node.id);
			return {
				...node,
				state: here
					? progress.failed
						? "failed"
						: "current"
					: visits.has(node.id) || progress.ended.has(node.id)
						? "completed"
						: "ahead",
				visits: here && !top ? Math.max(count, 1) : count,
				...(copies.length === 0 ? {} : { copies: copies.toSorted() }),
				...(node.child === undefined
					? {}
					: { child: stated(node.child, false) }),
			};
		}),
	});
	return stated(graph, true);
}
