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

export type ForceNode = { id: string; radius: number };

/** A link that pulls its ends together; a `strength` of 1 pulls hardest. */
export type ForceLink = { source: string; target: string; strength: number };

type Datum = SimulationNodeDatum & ForceNode;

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
		.force("x", forceX<Datum>(0).strength(0.04))
		.force("y", forceY<Datum>(0).strength(0.04))
		.stop()
		.tick(400);
	return new Map(
		data.map((datum) => [datum.id, { x: datum.x ?? 0, y: datum.y ?? 0 }]),
	);
}
