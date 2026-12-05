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

/** The centre of each node of an undirected weighted graph, laid out with d3-force. */
export function forcePlaces(
	nodes: readonly ForceNode[],
	links: readonly ForceLink[],
): Map<string, Point> {
	const data: Datum[] = nodes.map((node) => ({ ...node }));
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
	forceSimulation(data)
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
		.stop()
		.tick(400);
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
