import "@xyflow/react/dist/style.css";

import * as stylex from "@stylexjs/stylex";
import {
	Background,
	BackgroundVariant,
	BaseEdge,
	type Edge,
	type EdgeProps,
	Handle,
	type Node,
	type NodeProps,
	Position,
	ReactFlow,
	ReactFlowProvider,
	useInternalNode,
} from "@xyflow/react";
import { type ReactNode, useMemo, useRef } from "react";

import { board } from "./board-styles.ts";
import { forcePlaces } from "./expertise-layout.ts";
import { LegendFrame } from "./graph-core-view.tsx";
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
	handle: {
		position: "absolute",
		top: "50%",
		left: "50%",
		opacity: 0,
		pointerEvents: "none",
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
			<Handle
				type="target"
				position={Position.Top}
				className={clsx(styles.handle)}
				style={{ top: data.diameter / 2 }}
			/>
			<Handle
				type="source"
				position={Position.Bottom}
				className={clsx(styles.handle)}
				style={{ top: data.diameter / 2 }}
			/>
			<span className={clsx(styles.label)}>{data.label}</span>
			{data.meta === null ? null : (
				<span className={clsx(styles.meta)}>{data.meta}</span>
			)}
		</div>
	);
}

const nodeTypes = { dot: Dot };

const centreOf = (node: Node<DotData> | undefined) =>
	node === undefined
		? null
		: {
				x: node.position.x + node.data.diameter / 2,
				y: node.position.y + node.data.diameter / 2,
			};

/** A straight line between the dot centres; it does not read the handle bounds, so the label under a dot cannot shift it. */
function CentreLine({ source, target, style }: EdgeProps) {
	const from = centreOf(useInternalNode<Node<DotData>>(source));
	const to = centreOf(useInternalNode<Node<DotData>>(target));
	if (from === null || to === null) return null;
	return (
		<BaseEdge path={`M ${from.x} ${from.y} L ${to.x} ${to.y}`} style={style} />
	);
}

const edgeTypes = { centre: CentreLine };

const diameterOf = (node: GraphNode) =>
	(node.kind === "topic" ? 18 : 14) + node.size * 30;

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
	useShortcut("clearExpertPicks", () => onPick([]), picked.length > 0);
	const flowNodes = useMemo(
		(): Node<DotData, "dot">[] =>
			nodes.map((node) => {
				const diameter = diameterOf(node);
				const place = places.get(node.id) ?? { x: 0, y: 0 };
				return {
					id: node.id,
					type: "dot",
					position: { x: place.x - diameter / 2, y: place.y - diameter / 2 },
					width: diameter,
					height: diameter,
					data: {
						...node,
						diameter,
						faded: near !== null && !near.has(node.id),
						picked: pickSet.has(node.id),
					},
				};
			}),
		[nodes, places, near, pickSet],
	);
	const flowEdges = useMemo(
		(): Edge[] =>
			links.map((link) => {
				const lit =
					near === null ||
					(near.has(link.source) &&
						near.has(link.target) &&
						(pickSet.has(link.source) || pickSet.has(link.target)));
				return {
					id: link.id,
					source: link.source,
					target: link.target,
					type: "centre",
					style: {
						strokeWidth: 1 + link.weight * 5,
						opacity: lit ? 0.35 + link.weight * 0.5 : 0.06,
						...(link.dashed ? { strokeDasharray: "4 4" } : {}),
					},
				};
			}),
		[links, near, pickSet],
	);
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
						edges={flowEdges}
						nodeTypes={nodeTypes}
						edgeTypes={edgeTypes}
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
						onNodeClick={(event, node) => {
							if (event.shiftKey) {
								onPick(
									pickSet.has(node.id)
										? picked.filter((id) => id !== node.id)
										: [...picked, node.id],
								);
								return;
							}
							onPick(
								picked.length === 1 && picked[0] === node.id ? [] : [node.id],
							);
						}}
						onPaneClick={() => onPick([])}
						minZoom={0.05}
						fitView
						fitViewOptions={{ padding: 0.1 }}
						proOptions={{ hideAttribution: true }}
					>
						<Background variant={BackgroundVariant.Dots} gap={18} />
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
									fitOptions={() => ({ padding: 0.1 })}
								/>
							</div>
						</FloatPanel>
					</div>
				</div>
			</ReactFlowProvider>
		</section>
	);
}
