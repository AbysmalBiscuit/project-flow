import type { ELK, ElkExtendedEdge, ElkNode } from "elkjs/lib/elk-api.js";

import type { RunGraph, RunGraphEdge, RunGraphNode } from "./domain.ts";
import {
	directionOptions,
	frameTree,
	padding,
	placeTree,
	type Point,
	type Rect,
} from "./graph-core.ts";
import type { FlowGap } from "./graph-flow.ts";
import type { NodeSize } from "./graph-sizes.ts";
import type { GraphDirection } from "./view-settings.ts";

/** The size of each stage card, and the gaps between the stages. */
export type StageScale = { size: NodeSize; gap: FlowGap };

export const stageSize: NodeSize = { width: 216, height: 84 };

/** The run page: each card holds the run state of its stage. */
export const runStageScale: StageScale = {
	size: stageSize,
	gap: { along: 300, across: 140 },
};

/** The Workflows diagram: each card holds only the stage label and its role. */
export const diagramStageScale: StageScale = {
	size: { width: 112, height: 40 },
	gap: { along: 72, across: 32 },
};

/** The gap between a child graph frame's border and its stages. */
export const stageFramePad = 16;

const rootId = "root";

/** The id of the frame around the child graph that the stage `caller` calls. */
export function stageFrameId(caller: string): string {
	return `frame\n${caller}`;
}

/** The text that an edge shows: its label, else its condition. */
export function edgeText(edge: RunGraphEdge): string | undefined {
	return edge.label ?? edge.condition;
}

/** A laid edge: the points of its route, and the place of its text. */
export type LaidEdge = RunGraphEdge & {
	id: string;
	points: Point[];
	text?: Rect & { text: string };
};

export type WorkflowLayout = {
	stages: Map<string, Point>;
	/** The frame of each open child graph, its caller stage at the top. */
	frames: Map<string, Rect>;
	edges: LaidEdge[];
};

/** Each stage that the graph shows: a stage of a child graph shows while each frame that holds it is open. */
export function shownStages(
	graph: RunGraph,
	open: ReadonlySet<string>,
): RunGraphNode[] {
	return graph.nodes.flatMap((node) => [
		node,
		...(isFramed(node, open) ? shownStages(node.child, open) : []),
	]);
}

/** True when the child graph frame of the stage is open and holds at least one stage. */
function isFramed(
	node: RunGraphNode,
	open: ReadonlySet<string>,
): node is RunGraphNode & { child: RunGraph } {
	return (
		open.has(node.id) && node.child !== undefined && node.child.nodes.length > 0
	);
}

/**
 * Where the edges of each open caller end: into the start stage of its child
 * graph, and out of its exit stage. The frame takes the edges of a child graph
 * that has no such stage.
 */
function frameEnds(framed: readonly (RunGraphNode & { child: RunGraph })[]) {
	const callers = new Map(framed.map((node) => [node.id, node.child]));
	const endOf = (id: string, kind: "start" | "exit"): string => {
		const child = callers.get(id);
		if (child === undefined) {
			return id;
		}
		return child.edges.length === 0
			? stageFrameId(id)
			: (child.nodes.find((node) => node.kind === kind)?.id ??
					stageFrameId(id));
	};
	return {
		into: (id: string) => endOf(id, "start"),
		outOf: (id: string) => endOf(id, "exit"),
	};
}

/** Each edge that ELK laid out, below each node of the laid tree. */
function laidEdges(laid: ElkNode): ElkExtendedEdge[] {
	return [
		...(laid.edges ?? []),
		...(laid.children ?? []).flatMap((child) => laidEdges(child)),
	];
}

/**
 * Lays out a run's workflow graph with ELK `layered`, back edges and self-loops kept.
 *
 * The layout has no layer bound. `textSize` sizes the text of each edge. Each
 * caller in `open` frames its child graph, with the caller in the top left corner. An edge
 * of the caller enters the start stage and leaves the exit stage of that graph.
 */
export async function layoutWorkflow(
	elk: ELK,
	graph: RunGraph,
	open: ReadonlySet<string>,
	direction: GraphDirection,
	textSize: (text: string) => NodeSize,
	scale: StageScale = runStageScale,
): Promise<WorkflowLayout> {
	const stageSize = scale.size;
	const framedNodes = shownStages(graph, open).filter((node) =>
		isFramed(node, open),
	);
	// A workflow loops back often. Breaking cycles depth first from the nodes in
	// workflow order keeps each edge out of start pointing along the flow.
	const options = {
		...directionOptions(direction, stageSize, scale.gap),
		"elk.layered.cycleBreaking.strategy": "DEPTH_FIRST",
		// ELK fails on an edge that crosses a frame border when it keeps the model order.
		...(framedNodes.length === 0
			? { "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES" }
			: {}),
	};
	// The caller card sits beside the flow, so an arrow into the start stage does not cross it.
	const framePadding =
		direction === "top-to-bottom"
			? `[top=${stageFramePad * 2},left=${stageFramePad * 2 + stageSize.width},bottom=${stageFramePad * 2},right=${stageFramePad}]`
			: padding(stageFramePad * 2 + stageSize.height, stageFramePad);
	const callerOf = new Map(
		framedNodes.map((node) => [stageFrameId(node.id), node.id]),
	);
	const holderOf = new Map<string, string>();
	const hold = (inner: RunGraph, holder: string) => {
		for (const node of inner.nodes) {
			const framed = isFramed(node, open);
			holderOf.set(framed ? stageFrameId(node.id) : node.id, holder);
			if (framed) {
				hold(node.child, stageFrameId(node.id));
			}
		}
	};
	hold(graph, rootId);
	const shownEdges = [graph, ...framedNodes.map((node) => node.child)].flatMap(
		(inner) => inner.edges,
	);
	const ends = frameEnds(framedNodes);
	const tree = frameTree({
		holderOf,
		optionsOf: (id) =>
			callerOf.has(id)
				? {
						...options,
						"elk.padding": framePadding,
						"elk.nodeSize.constraints": "MINIMUM_SIZE",
						"elk.nodeSize.minimum": `(${stageSize.width + stageFramePad * 2}, ${stageSize.height + stageFramePad * 2})`,
					}
				: undefined,
		sizeOf: () => stageSize,
		edges: [],
		selfLoops: true,
	});
	const laid = await elk.layout({
		id: rootId,
		layoutOptions: {
			...options,
			"elk.json.edgeCoords": "ROOT",
			...(framedNodes.length === 0
				? {}
				: { "elk.hierarchyHandling": "INCLUDE_CHILDREN" }),
		},
		children: tree.children(rootId),
		edges: shownEdges.map((edge, index) => {
			const text = edgeText(edge);
			return {
				id: `edge${index}`,
				sources: [ends.outOf(edge.from)],
				targets: [ends.into(edge.to)],
				...(text === undefined
					? {}
					: { labels: [{ id: `text${index}`, text, ...textSize(text) }] }),
			};
		}),
	});
	const layout: WorkflowLayout = {
		stages: new Map(),
		frames: new Map(),
		edges: [],
	};
	for (const [id, rect] of placeTree(laid, { x: 0, y: 0 })) {
		const caller = callerOf.get(id);
		if (caller === undefined) {
			layout.stages.set(id, { x: rect.x, y: rect.y });
			continue;
		}
		layout.frames.set(caller, rect);
		layout.stages.set(caller, {
			x: rect.x + stageFramePad,
			y: rect.y + stageFramePad,
		});
	}
	for (const edge of laidEdges(laid)) {
		const source = shownEdges[Number(edge.id.slice("edge".length))];
		if (source === undefined) {
			continue;
		}
		const points = (edge.sections ?? []).flatMap((section) => [
			section.startPoint,
			...(section.bendPoints ?? []),
			section.endPoint,
		]);
		const label = edge.labels?.[0];
		layout.edges.push({
			...source,
			from: edge.sources[0] ?? source.from,
			to: edge.targets[0] ?? source.to,
			id: edge.id,
			points,
			...(label?.text === undefined
				? {}
				: {
						text: {
							text: label.text,
							x: label.x ?? 0,
							y: label.y ?? 0,
							width: label.width ?? 0,
							height: label.height ?? 0,
						},
					}),
		});
	}
	return layout;
}
