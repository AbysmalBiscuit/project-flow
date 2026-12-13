import * as stylex from "@stylexjs/stylex";
import { useStore } from "@xyflow/react";
import { useEffect, useMemo, useRef } from "react";

import type { GraphLink, GraphNode } from "./expertise-graph.tsx";
import type { Point } from "./graph-core.ts";
import { colours, stateColours, type } from "./tokens.stylex.ts";
import { clsx } from "./ui.ts";

const styles = stylex.create({
	canvas: {
		position: "absolute",
		inset: 0,
		zIndex: 0,
		width: "100%",
		height: "100%",
		pointerEvents: "none",
		fontSize: type.meta,
		fontWeight: type.weight,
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

/** The links of one look, as flat `x1, y1, x2, y2` runs. */
type LineBatch = {
	key: string;
	segments: number[];
	width: number;
	opacity: number;
	dashed: boolean;
};

/** The dash and gap length of a dashed link, in screen pixels, so that a zoomed-in link draws few dashes. */
const DASH = 4;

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
			segments: [],
			width: 1 + weight * 5,
			opacity: lit ? 0.35 + weight * 0.5 : 0.06,
			dashed: link.dashed,
		};
		batch.segments.push(from.x, from.y, to.x, to.y);
		batches.set(key, batch);
	}
	return [...batches.values()];
}

/** The zoom under which a label is too small to read, so the canvas draws no labels. */
export const SKETCH_ZOOM = 0.45;

/** A label that the canvas draws under a sketch dot. */
type Label = {
	x: number;
	y: number;
	/** The distance from the dot centre to the top of the text. */
	offset: number;
	text: string;
	faded: boolean;
};

/** The labels of the sketch dots, under their dots. */
export function sketchLabels(
	nodes: readonly GraphNode[],
	places: ReadonlyMap<string, Point>,
	near: ReadonlySet<string> | null,
): Label[] {
	return nodes.flatMap((node) => {
		const place = places.get(node.id);
		return place === undefined
			? []
			: [
					{
						x: place.x,
						y: place.y,
						offset: diameterOf(node) / 2 + LABEL_GAP,
						text: node.label,
						faded: near !== null && !near.has(node.id),
					},
				];
	});
}

/** The space between a sketch dot and its label, in flow units. */
const LABEL_GAP = 2;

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
	labels,
}: {
	lines: readonly LineBatch[];
	dots: readonly DotBatch[];
	labels: readonly Label[];
}) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [x, y, zoom] = useStore((state) => state.transform);
	const width = useStore((state) => state.width);
	const height = useStore((state) => state.height);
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
		const left = -x / zoom;
		const top = -y / zoom;
		const right = left + width / zoom;
		const bottom = top + height / zoom;
		context.strokeStyle = resolvedColour(element, colours.graphEdge);
		for (const batch of lines) {
			context.globalAlpha = batch.opacity;
			context.lineWidth = batch.width;
			context.setLineDash(batch.dashed ? [DASH / zoom, DASH / zoom] : []);
			context.beginPath();
			const run = batch.segments;
			for (let at = 0; at + 3 < run.length; at += 4) {
				const x1 = run[at] ?? 0;
				const y1 = run[at + 1] ?? 0;
				const x2 = run[at + 2] ?? 0;
				const y2 = run[at + 3] ?? 0;
				if (
					Math.max(x1, x2) < left ||
					Math.min(x1, x2) > right ||
					Math.max(y1, y2) < top ||
					Math.min(y1, y2) > bottom
				) {
					continue;
				}
				context.moveTo(x1, y1);
				context.lineTo(x2, y2);
			}
			context.stroke();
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
		if (zoom < SKETCH_ZOOM || labels.length === 0) return;
		const style = getComputedStyle(element);
		context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
		context.textAlign = "center";
		context.textBaseline = "top";
		context.fillStyle = resolvedColour(element, colours.ink);
		for (const label of labels) {
			if (
				label.x < left ||
				label.x > right ||
				label.y < top ||
				label.y > bottom
			) {
				continue;
			}
			context.globalAlpha = label.faded ? 0.18 : 1;
			context.fillText(label.text, label.x, label.y + label.offset);
		}
	}, [x, y, zoom, width, height, lines, dotShapes, labels]);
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
