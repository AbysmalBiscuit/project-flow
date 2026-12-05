import type { Database } from "bun:sqlite";

import { type ExpertiseGraph, expertiseGraph } from "./expertise-page.ts";

/** The last expertise graph that a factory served, with the factory and the time. */
export type StoredExpertise = {
	factory: string;
	url: string;
	fetchedAt: string;
	graph: ExpertiseGraph;
};

export type ExpertiseStore = {
	read: () => StoredExpertise | null;
	write: (stored: StoredExpertise) => void;
};

type Row = { factory: string; url: string; fetched_at: string; graph: string };

function parsedGraph(text: string): ExpertiseGraph | null {
	try {
		const parsed = expertiseGraph.safeParse(JSON.parse(text));
		return parsed.success ? parsed.data : null;
	} catch {
		return null;
	}
}

/** The one stored expertise graph. A row that no longer parses reads as no graph, and the next read writes it again. */
export function expertiseStore(db: Database): ExpertiseStore {
	db.run(`
		create table if not exists expertise_graph (
			id integer primary key check (id = 1),
			factory text not null,
			url text not null,
			fetched_at text not null,
			graph text not null
		)
	`);
	const select = db.query<Row, []>(
		"select factory, url, fetched_at, graph from expertise_graph where id = 1",
	);
	const upsert = db.query(
		"insert into expertise_graph (id, factory, url, fetched_at, graph) values (1, ?, ?, ?, ?) on conflict(id) do update set factory = excluded.factory, url = excluded.url, fetched_at = excluded.fetched_at, graph = excluded.graph",
	);
	return {
		read: () => {
			const row = select.get();
			if (row === null) {
				return null;
			}
			const graph = parsedGraph(row.graph);
			return graph === null
				? null
				: {
						factory: row.factory,
						url: row.url,
						fetchedAt: row.fetched_at,
						graph,
					};
		},
		write: (stored) => {
			upsert.run(
				stored.factory,
				stored.url,
				stored.fetchedAt,
				JSON.stringify(stored.graph),
			);
		},
	};
}
