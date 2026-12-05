import "@xyflow/react/dist/style.css";

import * as stylex from "@stylexjs/stylex";
import {
	Background,
	BackgroundVariant,
	type Edge,
	Handle,
	type Node,
	type NodeProps,
	Position,
	ReactFlow,
	ReactFlowProvider,
} from "@xyflow/react";
import { type ReactNode, useMemo, useRef } from "react";

import { board } from "./board-styles.ts";
import { forcePlaces } from "./expertise-layout.ts";
import { LegendFrame } from "./graph-core-view.tsx";
import { float, FloatPanel } from "./graph-float.tsx";
import { GraphTools } from "./graph-pane.tsx";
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

export function LegendSample({
	shape,
	tone,
}: {
	shape:
		| "person"
		| "personLarge"
		| "topic"
		| "topicLarge"
		| "line"
		| "lineThick"
		| "dashed";
	tone?: number | null;
}) {
	if (shape === "line") {
		return <span {...stylex.props(board.legendSwatch)} />;
	}
	if (shape === "lineThick") {
		return <span {...stylex.props(board.legendSwatch, styles.legendThick)} />;
	}
	if (shape === "dashed") {
		return (
			<span {...stylex.props(board.legendSwatch, board.legendSwatchDone)} />
		);
	}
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
				!isTopic &&
					typeof tone === "number" &&
					toneList[tone % toneList.length],
			)}
		/>
	);
}

function Dot({ data }: NodeProps<Node<DotData, "dot">>) {
	return (
		<div
			className={clsx(styles.node, data.faded && styles.faded)}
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

const diameterOf = (node: GraphNode) =>
	(node.kind === "topic" ? 18 : 14) + node.size * 30;

/** A force graph of people and topics. A pick fades each node that no link joins to the picked node. */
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
	picked: string | null;
	onPick: (id: string | null) => void;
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
	const near = useMemo(() => {
		if (picked === null) {
			return null;
		}
		const found = new Set([picked]);
		for (const link of links) {
			if (link.source === picked) found.add(link.target);
			if (link.target === picked) found.add(link.source);
		}
		return found;
	}, [links, picked]);
	const flowNodes = useMemo(
		(): Node<DotData, "dot">[] =>
			nodes.map((node) => {
				const diameter = diameterOf(node);
				const place = places.get(node.id) ?? { x: 0, y: 0 };
				return {
					id: node.id,
					type: "dot",
					position: { x: place.x - diameter / 2, y: place.y - diameter / 2 },
					data: {
						...node,
						diameter,
						faded: near !== null && !near.has(node.id),
						picked: node.id === picked,
					},
				};
			}),
		[nodes, places, near, picked],
	);
	const flowEdges = useMemo(
		(): Edge[] =>
			links.map((link) => {
				const lit =
					near === null ||
					(near.has(link.source) &&
						near.has(link.target) &&
						(link.source === picked || link.target === picked));
				return {
					id: link.id,
					source: link.source,
					target: link.target,
					type: "straight",
					style: {
						strokeWidth: 1 + link.weight * 5,
						opacity: lit ? 0.35 + link.weight * 0.5 : 0.06,
						...(link.dashed ? { strokeDasharray: "4 4" } : {}),
					},
				};
			}),
		[links, near, picked],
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
						nodesDraggable={false}
						nodesConnectable={false}
						elementsSelectable={false}
						zoomOnDoubleClick={false}
						onNodeClick={(_event, node) =>
							onPick(node.id === picked ? null : node.id)
						}
						onPaneClick={() => onPick(null)}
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
