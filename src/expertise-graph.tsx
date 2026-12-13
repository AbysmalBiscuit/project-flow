import "@xyflow/react/dist/style.css";

import * as stylex from "@stylexjs/stylex";
import {
	Background,
	BackgroundVariant,
	type Node,
	type NodeProps,
	ReactFlow,
	type ReactFlowInstance,
	ReactFlowProvider,
	useStore,
} from "@xyflow/react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { board } from "./board-styles.ts";
import {
	diameterOf,
	dotBatches,
	Drawing,
	lineBatches,
	nearestNode,
	SKETCH_ZOOM,
	sketchLabels,
} from "./expertise-canvas.tsx";
import { forcePlaces } from "./expertise-layout.ts";
import { LegendFrame } from "./graph-core-view.tsx";
import type { Point } from "./graph-core.ts";
import { float, FloatPanel } from "./graph-float.tsx";
import { GraphTools } from "./graph-pane.tsx";
import { useShortcut } from "./shortcuts.ts";
import { floatPanelLabel } from "./terms.ts";
import {
	colours,
	measure,
	radius,
	space,
	stateColours,
	type,
} from "./tokens.stylex.ts";
import { cards } from "./ui-styles.ts";
import { clsx } from "./ui.ts";

const styles = stylex.create({
	pane: {
		position: "relative",
		display: "flex",
		flexDirection: "column",
		flex: "1 1 auto",
		minHeight: 0,
		height: "100%",
	},
	fill: {
		position: "relative",
		flex: "1 1 auto",
		minHeight: 0,
		height: "100%",
	},
	node: {
		position: "relative",
		display: "flex",
		flexDirection: "column",
		alignItems: "center",
		cursor: "pointer",
		transitionProperty: "opacity",
		transitionDuration: "120ms",
	},
	faded: { opacity: 0.18 },
	dot: {
		flexShrink: 0,
		boxSizing: "border-box",
		borderWidth: measure.focus,
		borderStyle: "solid",
		borderColor: colours.lineStrong,
		borderRadius: radius.pill,
		backgroundColor: colours.raised,
	},
	topic: {
		borderRadius: radius.md,
		backgroundColor: colours.surfaceMuted,
	},
	picked: {
		outline: `${measure.focus} solid ${colours.focus}`,
		outlineOffset: measure.focus,
	},
	label: {
		marginTop: space.twoXs,
		color: colours.ink,
		fontSize: type.meta,
		fontWeight: type.weight,
		whiteSpace: "nowrap",
	},
	meta: {
		color: colours.inkSoft,
		fontSize: type.tag,
		whiteSpace: "nowrap",
	},
	legendDot: {
		display: "inline-block",
		flexShrink: 0,
		width: `calc(${measure.dot} * 1.5)`,
		height: `calc(${measure.dot} * 1.5)`,
		borderWidth: measure.hairline,
	},
	legendLarge: {
		width: `calc(${measure.dot} * 2.5)`,
		height: `calc(${measure.dot} * 2.5)`,
	},
	legendSquare: {
		borderRadius: radius.sm,
	},
	legendThick: {
		height: `calc(${measure.hairline} * 3)`,
	},
});

const tones = stylex.create({
	t0: { borderColor: stateColours.inProgress },
	t1: { borderColor: stateColours.inReview },
	t2: { borderColor: stateColours.awaitingMerge },
	t3: { borderColor: stateColours.done },
	t4: { borderColor: colours.warn },
	t5: { borderColor: colours.danger },
	t6: { borderColor: colours.accent },
	t7: { borderColor: stateColours.backlog },
});

const toneList = [
	tones.t0,
	tones.t1,
	tones.t2,
	tones.t3,
	tones.t4,
	tones.t5,
	tones.t6,
	tones.t7,
];

export type GraphNode = {
	id: string;
	label: string;
	meta: string | null;
	kind: "person" | "topic";
	/** The share of the largest score, from 0 to 1. */
	size: number;
	/** The index of the group colour, or null for none. */
	tone: number | null;
	/** The groups the layout pulls the node towards; a node in several groups sits between them. */
	groups?: readonly string[];
};

export type GraphLink = {
	id: string;
	source: string;
	target: string;
	/** The share of the largest weight, from 0 to 1. */
	weight: number;
	dashed: boolean;
};

type DotData = GraphNode & {
	faded: boolean;
	picked: boolean;
	diameter: number;
};

type DotNode = Node<DotData, "dot">;

/** The most nodes in view that the graph renders as live nodes; with more in view, the canvas draws them as a sketch. */
const LIVE_NODES = 150;

/** The distance in screen pixels within which a click on the sketch picks a dot. */
const SKETCH_HIT = 8;

/** Fit options that count the nodes the sketch hides. */
const fitOptions = { padding: 0.1, includeHiddenNodes: true };

type LegendShape =
	| "person"
	| "personLarge"
	| "topic"
	| "topicLarge"
	| "line"
	| "lineThick"
	| "dashed";

const lineSamples = {
	line: [board.legendSwatch],
	lineThick: [board.legendSwatch, styles.legendThick],
	dashed: [board.legendSwatch, board.legendSwatchDone],
} as const;

function DotSample({
	shape,
	tone,
}: {
	shape: Exclude<LegendShape, keyof typeof lineSamples>;
	tone: number | null;
}) {
	const isTopic = shape === "topic" || shape === "topicLarge";
	const isLarge = shape === "personLarge" || shape === "topicLarge";
	return (
		<span
			{...stylex.props(
				styles.dot,
				styles.legendDot,
				isLarge && styles.legendLarge,
				isTopic && styles.topic,
				isTopic && styles.legendSquare,
				!isTopic && tone !== null && toneList[tone % toneList.length],
			)}
		/>
	);
}

export function LegendSample({
	shape,
	tone = null,
}: {
	shape: LegendShape;
	tone?: number | null;
}) {
	if (shape === "line" || shape === "lineThick" || shape === "dashed") {
		return <span {...stylex.props(lineSamples[shape])} />;
	}
	return <DotSample shape={shape} tone={tone} />;
}

function Dot({ data }: NodeProps<Node<DotData, "dot">>) {
	return (
		<div
			className={clsx(styles.node, data.faded && styles.faded)}
			style={{ width: data.diameter, height: data.diameter }}
			data-expertise-node={data.id}
		>
			<div
				className={clsx(
					styles.dot,
					data.kind === "topic" && styles.topic,
					data.tone !== null && toneList[data.tone % toneList.length],
					data.picked && styles.picked,
				)}
				style={{ width: data.diameter, height: data.diameter }}
			/>
			<span className={clsx(styles.label)}>{data.label}</span>
			{data.meta === null ? null : (
				<span className={clsx(styles.meta)}>{data.meta}</span>
			)}
		</div>
	);
}

const nodeTypes = { dot: Dot };

/** Reports whether the graph is a sketch: the zoom is under `SKETCH_ZOOM`, or more than `LIVE_NODES` nodes are in view. It renders inside the flow, where the viewport is in the store. */
function SketchWatch({
	points,
	onSketch,
}: {
	points: readonly Point[];
	onSketch: (sketch: boolean) => void;
}) {
	const sketch = useStore((state) => {
		const [x, y, zoom] = state.transform;
		if (zoom < SKETCH_ZOOM) return true;
		const left = -x / zoom;
		const top = -y / zoom;
		const right = left + state.width / zoom;
		const bottom = top + state.height / zoom;
		let inView = 0;
		for (const point of points) {
			if (
				point.x >= left &&
				point.x <= right &&
				point.y >= top &&
				point.y <= bottom &&
				++inView > LIVE_NODES
			) {
				return true;
			}
		}
		return false;
	});
	useEffect(() => onSketch(sketch), [sketch, onSketch]);
	return null;
}

/** A force graph of people and topics. A pick fades each node that no link joins to a picked node. Shift adds nodes to the picks by click or drag, and Esc clears them. */
export function ExpertiseGraph({
	id = "expertise-graph",
	nodes,
	links,
	picked,
	onPick,
	label,
	legend,
}: {
	id?: string;
	nodes: readonly GraphNode[];
	links: readonly GraphLink[];
	picked: readonly string[];
	onPick: (ids: readonly string[]) => void;
	label: string;
	legend?: ReactNode;
}) {
	const shape = useMemo(
		() =>
			JSON.stringify([
				nodes.map((node) => node.id),
				nodes.map((node) => node.groups ?? []),
				links.map((link) => [link.source, link.target]),
			]),
		[nodes, links],
	);
	const laid = useRef<{
		shape: string;
		places: ReturnType<typeof forcePlaces>;
	} | null>(null);
	if (laid.current?.shape !== shape) {
		laid.current = {
			shape,
			places: forcePlaces(
				nodes.map((node) => ({
					id: node.id,
					radius: diameterOf(node) / 2,
					groups: node.groups ?? [],
				})),
				links.map((link) => ({
					source: link.source,
					target: link.target,
					strength: link.weight,
				})),
			),
		};
	}
	const places = laid.current.places;
	const pickSet = useMemo(() => new Set(picked), [picked]);
	const near = useMemo(() => {
		if (pickSet.size === 0) {
			return null;
		}
		const found = new Set(pickSet);
		for (const link of links) {
			if (pickSet.has(link.source)) found.add(link.target);
			if (pickSet.has(link.target)) found.add(link.source);
		}
		return found;
	}, [links, pickSet]);
	const dragged = useRef<Set<string> | null>(null);
	const flow = useRef<ReactFlowInstance<DotNode> | null>(null);
	const [sketched, setSketched] = useState(false);
	useShortcut("clearExpertPicks", () => onPick([]), picked.length > 0);
	const flowNodes = useMemo(
		(): DotNode[] =>
			nodes.map((node) => {
				const diameter = diameterOf(node);
				const place = places.get(node.id) ?? { x: 0, y: 0 };
				return {
					id: node.id,
					type: "dot",
					position: { x: place.x - diameter / 2, y: place.y - diameter / 2 },
					width: diameter,
					height: diameter,
					hidden: sketched,
					data: {
						...node,
						diameter,
						faded: near !== null && !near.has(node.id),
						picked: pickSet.has(node.id),
					},
				};
			}),
		[nodes, places, near, pickSet, sketched],
	);
	const lines = useMemo(
		() => lineBatches(links, places, near, pickSet),
		[links, places, near, pickSet],
	);
	const dots = useMemo(
		() => (sketched ? dotBatches(nodes, places, near, pickSet) : []),
		[sketched, nodes, places, near, pickSet],
	);
	const labels = useMemo(
		() => (sketched ? sketchLabels(nodes, places, near) : []),
		[sketched, nodes, places, near],
	);
	const points = useMemo(() => [...places.values()], [places]);
	const pickNode = (nodeId: string, adding: boolean) => {
		if (adding) {
			onPick(
				pickSet.has(nodeId)
					? picked.filter((id) => id !== nodeId)
					: [...picked, nodeId],
			);
			return;
		}
		onPick(picked.length === 1 && picked[0] === nodeId ? [] : [nodeId]);
	};
	return (
		<section
			id={id}
			className={clsx(cards.graph, styles.pane)}
			aria-label={label}
		>
			<ReactFlowProvider>
				<div className={clsx(board.graphPane, styles.fill)}>
					<ReactFlow
						key={shape}
						nodes={flowNodes}
						nodeTypes={nodeTypes}
						onlyRenderVisibleElements
						nodesDraggable={false}
						nodesConnectable={false}
						elementsSelectable
						selectionKeyCode="Shift"
						multiSelectionKeyCode={null}
						selectNodesOnDrag={false}
						onSelectionStart={() => {
							dragged.current = new Set();
						}}
						onNodesChange={(changes) => {
							const set = dragged.current;
							if (set === null) return;
							for (const change of changes) {
								if (change.type !== "select") continue;
								if (change.selected) set.add(change.id);
								else set.delete(change.id);
							}
						}}
						onSelectionEnd={() => {
							const set = dragged.current;
							dragged.current = null;
							if (set !== null && set.size > 0) {
								onPick([...new Set([...picked, ...set])]);
							}
						}}
						zoomOnDoubleClick={false}
						onNodeClick={(event, node) => pickNode(node.id, event.shiftKey)}
						onPaneClick={(event) => {
							const view = flow.current;
							const hit =
								sketched && view !== null
									? nearestNode(
											nodes,
											places,
											view.screenToFlowPosition({
												x: event.clientX,
												y: event.clientY,
											}),
											SKETCH_HIT / view.getZoom(),
										)
									: null;
							if (hit === null) onPick([]);
							else pickNode(hit, event.shiftKey);
						}}
						onInit={(view) => {
							flow.current = view;
						}}
						minZoom={0.02}
						fitView
						fitViewOptions={fitOptions}
						proOptions={{ hideAttribution: true }}
					>
						<Background variant={BackgroundVariant.Dots} gap={18} />
						<SketchWatch points={points} onSketch={setSketched} />
						<Drawing lines={lines} dots={dots} labels={labels} />
					</ReactFlow>
					{legend === undefined ? null : (
						<div className={clsx(float.overlay)} data-graph-overlay="">
							<LegendFrame id={`${id}-legend`} label={label}>
								{legend}
							</LegendFrame>
						</div>
					)}
					<div className={clsx(float.corner)}>
						<FloatPanel
							id="graph-controls"
							label={floatPanelLabel.controls}
							icon="sliders"
							grow="up"
							pin="first"
						>
							<div className={clsx(float.group)}>
								<GraphTools
									probeId={`${id}-viewport`}
									fitId={`${id}-fit`}
									scope={`#${id}`}
									fitOptions={() => fitOptions}
								/>
							</div>
						</FloatPanel>
					</div>
				</div>
			</ReactFlowProvider>
		</section>
	);
}
