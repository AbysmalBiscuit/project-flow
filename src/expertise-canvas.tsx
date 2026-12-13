import * as stylex from "@stylexjs/stylex";
import { useStore } from "@xyflow/react";
import { useEffect, useMemo, useRef } from "react";

import type { GraphLink, GraphNode } from "./expertise-graph.tsx";
import type { Point } from "./graph-core.ts";
import { colours, stateColours } from "./tokens.stylex.ts";
import { clsx } from "./ui.ts";

const styles = stylex.create({
	canvas: {
		position: "absolute",
		inset: 0,
		zIndex: 0,
		width: "100%",
		height: "100%",
		pointerEvents: "none",
	},
});

/** The tone colours of the sketch, in the order of the dot tones. */
const toneColours = [
	stateColours.inProgress,
	stateColours.inReview,
	stateColours.awaitingMerge,
	stateColours.done,
	colours.warn,
	colours.danger,
	colours.accent,
	stateColours.backlog,
];

/** One path that draws every link of one look. */
type LineBatch = {
	key: string;
	path: string;
	width: number;
	opacity: number;
	dashed: boolean;
};

/** The weight steps that the link widths round to, so that the links fall into few batches. */
const WEIGHT_STEPS = 5;

/** The links as straight lines between the dot centres, in one path per look, so a large graph draws a few elements instead of one per link. */
export function lineBatches(
	links: readonly GraphLink[],
	places: ReadonlyMap<string, Point>,
	near: ReadonlySet<string> | null,
	pickSet: ReadonlySet<string>,
): LineBatch[] {
	const batches = new Map<string, LineBatch>();
	for (const link of links) {
		const from = places.get(link.source);
		const to = places.get(link.target);
		if (from === undefined || to === undefined) continue;
		const lit =
			near === null ||
			(near.has(link.source) &&
				near.has(link.target) &&
				(pickSet.has(link.source) || pickSet.has(link.target)));
		const weight = Math.round(link.weight * WEIGHT_STEPS) / WEIGHT_STEPS;
		const key = `${lit}-${link.dashed}-${weight}`;
		const batch = batches.get(key) ?? {
			key,
			path: "",
			width: 1 + weight * 5,
			opacity: lit ? 0.35 + weight * 0.5 : 0.06,
			dashed: link.dashed,
		};
		batch.path += `M ${from.x} ${from.y} L ${to.x} ${to.y} `;
		batches.set(key, batch);
	}
	return [...batches.values()];
}

/** One path that draws every sketch dot of one look. */
type DotBatch = {
	key: string;
	path: string;
	tone: number | null;
	faded: boolean;
	picked: boolean;
};

/** The dots as circles for people and squares for topics, in one path per look. */
export function dotBatches(
	nodes: readonly GraphNode[],
	places: ReadonlyMap<string, Point>,
	near: ReadonlySet<string> | null,
	pickSet: ReadonlySet<string>,
): DotBatch[] {
	const batches = new Map<string, DotBatch>();
	for (const node of nodes) {
		const place = places.get(node.id);
		if (place === undefined) continue;
		const tone = node.tone === null ? null : node.tone % toneColours.length;
		const faded = near !== null && !near.has(node.id);
		const picked = pickSet.has(node.id);
		const key = `${tone}-${faded}-${picked}`;
		const batch = batches.get(key) ?? { key, path: "", tone, faded, picked };
		const r = diameterOf(node) / 2;
		batch.path +=
			node.kind === "topic"
				? `M ${place.x - r} ${place.y - r} h ${2 * r} v ${2 * r} h ${-2 * r} z `
				: `M ${place.x - r} ${place.y} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 `;
		batches.set(key, batch);
	}
	return [...batches.values()];
}

/** The colour that a CSS colour value resolves to on `element`, so the canvas can draw a StyleX variable. */
function resolvedColour(element: HTMLElement, value: string): string {
	element.style.color = value;
	return getComputedStyle(element).color;
}

/** The links, and the dots while the graph is a sketch, drawn on one canvas under the nodes. A canvas redraws a few prebuilt paths per frame, where an SVG of thousands of lines rasters again on each zoom step. */
export function Drawing({
	lines,
	dots,
}: {
	lines: readonly LineBatch[];
	dots: readonly DotBatch[];
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [x, y, zoom] = useStore((state) => state.transform);
	const width = useStore((state) => state.width);
	const height = useStore((state) => state.height);
	const lineShapes = useMemo(
		() => lines.map((batch) => ({ ...batch, shape: new Path2D(batch.path) })),
		[lines],
	);
	const dotShapes = useMemo(
		() => dots.map((batch) => ({ ...batch, shape: new Path2D(batch.path) })),
		[dots],
	);
	useEffect(() => {
		const element = canvas.current;
		const context = element?.getContext("2d");
		if (element === null || context === null || context === undefined) return;
		const ratio = window.devicePixelRatio;
		element.width = Math.round(width * ratio);
		element.height = Math.round(height * ratio);
		context.setTransform(
			ratio * zoom,
			0,
			0,
			ratio * zoom,
			ratio * x,
			ratio * y,
		);
		context.strokeStyle = resolvedColour(element, colours.graphEdge);
		for (const batch of lineShapes) {
			context.globalAlpha = batch.opacity;
			context.lineWidth = batch.width;
			context.setLineDash(batch.dashed ? [4, 4] : []);
			context.stroke(batch.shape);
		}
		const plain = resolvedColour(element, colours.lineStrong);
		const focus = resolvedColour(element, colours.focus);
		const tones = toneColours.map((tone) => resolvedColour(element, tone));
		for (const batch of dotShapes) {
			context.globalAlpha = batch.faded ? 0.18 : 1;
			context.fillStyle = batch.picked
				? focus
				: batch.tone === null
					? plain
					: (tones[batch.tone] ?? plain);
			context.fill(batch.shape);
		}
	}, [x, y, zoom, width, height, lineShapes, dotShapes]);
	return <canvas ref={canvas} className={clsx(styles.canvas)} />;
}

/** The node nearest to `point`, when it lies within `reach` of the dot edge. */
export function nearestNode(
	nodes: readonly GraphNode[],
	places: ReadonlyMap<string, Point>,
	point: Point,
	reach: number,
): string | null {
	let found: string | null = null;
	let best = Number.POSITIVE_INFINITY;
	for (const node of nodes) {
		const place = places.get(node.id);
		if (place === undefined) continue;
		const gap =
			Math.hypot(place.x - point.x, place.y - point.y) - diameterOf(node) / 2;
		if (gap <= reach && gap < best) {
			best = gap;
			found = node.id;
		}
	}
	return found;
}

/** The dot diameter of a node, in flow units. */
export const diameterOf = (node: GraphNode) =>
	(node.kind === "topic" ? 18 : 14) + node.size * 30;
