import {
	forceCollide,
	forceLink,
	forceManyBody,
	forceSimulation,
	forceX,
	forceY,
	type SimulationNodeDatum,
} from "d3-force";

import type { Point } from "./graph-core.ts";

export type ForceNode = {
	id: string;
	radius: number;
	/** The groups the layout pulls the node towards; a node in several groups sits between them. */
	groups?: readonly string[];
};

/** A link that pulls its ends together; a `strength` of 1 pulls hardest. */
export type ForceLink = { source: string; target: string; strength: number };

type Datum = SimulationNodeDatum & ForceNode;

const GROUP_RING_UNIT = 220;
const GROUP_RING_MIN_RADIUS = 300;
const GROUPED_PULL = 0.25;
const UNGROUPED_PULL = 0.04;
const MAX_TICKS = 400;
const MIN_TICKS = 60;
/** The node count up to which the layout runs every tick; a larger graph runs fewer, so the layout cost stays near this size. */
const FULL_TICK_NODES = 600;

/** The tick count for a graph of `count` nodes. */
function ticksFor(count: number): number {
	return Math.round(
		Math.min(
			MAX_TICKS,
			Math.max(MIN_TICKS, (MAX_TICKS * FULL_TICK_NODES) / count),
		),
	);
}

/** The nodes in breadth-first order along the links, so that d3 seeds linked nodes near each other on its start spiral. */
function linkedOrder(
	nodes: readonly ForceNode[],
	links: readonly ForceLink[],
): ForceNode[] {
	const neighbours = new Map<string, string[]>();
	const join = (from: string, to: string) => {
		const list = neighbours.get(from);
		if (list === undefined) neighbours.set(from, [to]);
		else list.push(to);
	};
	for (const link of links) {
		join(link.source, link.target);
		join(link.target, link.source);
	}
	const byId = new Map(nodes.map((node) => [node.id, node]));
	const seen = new Set<string>();
	const ordered: ForceNode[] = [];
	for (const start of nodes) {
		if (seen.has(start.id)) continue;
		seen.add(start.id);
		const queue = [start.id];
		for (let at = 0; at < queue.length; at++) {
			const id = queue[at] ?? "";
			const node = byId.get(id);
			if (node !== undefined) ordered.push(node);
			for (const next of neighbours.get(id) ?? []) {
				if (seen.has(next) || !byId.has(next)) continue;
				seen.add(next);
				queue.push(next);
			}
		}
	}
	return ordered;
}

/** The centre of each node of an undirected weighted graph, laid out with d3-force. */
export function forcePlaces(
	nodes: readonly ForceNode[],
	links: readonly ForceLink[],
): Map<string, Point> {
	const data: Datum[] = linkedOrder(nodes, links).map((node) => ({ ...node }));
	const ids = new Set(data.map((datum) => datum.id));
	const shown = links
		.filter((link) => ids.has(link.source) && ids.has(link.target))
		.map((link) => ({ ...link }));
	const centres = groupCentres(nodes);
	const pointsOf = (datum: Datum): Point[] =>
		(datum.groups ?? []).flatMap((group) => {
			const centre = centres.get(group);
			return centre ? [centre] : [];
		});
	const targetOf = (datum: Datum): Point => {
		const points = pointsOf(datum);
		if (points.length === 0) return { x: 0, y: 0 };
		const sum = points.reduce(
			(total, point) => ({ x: total.x + point.x, y: total.y + point.y }),
			{ x: 0, y: 0 },
		);
		return { x: sum.x / points.length, y: sum.y / points.length };
	};
	const pullOf = (datum: Datum): number =>
		pointsOf(datum).length === 0 ? UNGROUPED_PULL : GROUPED_PULL;
	const simulation = forceSimulation(data)
		.force(
			"link",
			forceLink<Datum, ForceLink & { source: string; target: string }>(shown)
				.id((datum) => datum.id)
				.distance(160)
				.strength((link) => 0.05 + link.strength * 0.6),
		)
		.force("charge", forceManyBody<Datum>().strength(-420))
		.force(
			"collide",
			forceCollide<Datum>((datum) => datum.radius + 36),
		)
		.force("x", forceX<Datum>((datum) => targetOf(datum).x).strength(pullOf))
		.force("y", forceY<Datum>((datum) => targetOf(datum).y).strength(pullOf))
		.stop();
	const ticks = ticksFor(data.length);
	simulation.alphaDecay(1 - simulation.alphaMin() ** (1 / ticks)).tick(ticks);
	return new Map(
		data.map((datum) => [datum.id, { x: datum.x ?? 0, y: datum.y ?? 0 }]),
	);
}

/** The point each group is pulled towards, spread evenly on one ring in first-seen order. */
function groupCentres(nodes: readonly ForceNode[]): Map<string, Point> {
	const groups = [...new Set(nodes.flatMap((node) => node.groups ?? []))];
	const radius = Math.max(
		GROUP_RING_MIN_RADIUS,
		(GROUP_RING_UNIT * Math.sqrt(nodes.length)) / 2,
	);
	return new Map(
		groups.map((group, index) => {
			const angle = (2 * Math.PI * index) / groups.length;
			return [
				group,
				{ x: radius * Math.cos(angle), y: radius * Math.sin(angle) },
			];
		}),
	);
}
