import { expect } from "bun:test";

import type {
	ExpertiseGraphReply,
	ExpertisePage,
} from "../../src/expertise-page.ts";
import {
	type Answers,
	factoryFetch,
	type FactoryRequest,
	hubUrl,
	serve,
} from "../support/factory.ts";

export const person = (id: string, name: string, teams: string[]) => ({
	id,
	directory_id: `d-${id}`,
	name,
	role: null,
	teams,
	slack_id: `U-${id}`,
	email: null,
	github_login: null,
	forgejo_login: null,
	linear_user_id: null,
	left_at: null,
	left_by: null,
});

export const assertion = (
	id: string,
	who: string,
	topic: string,
	changes: Partial<ExpertiseGraphReply["assertions"][number]> = {},
) => ({
	id,
	person: who,
	relation: "works_on",
	topic,
	evidence_link: `https://slack.example/${id}`,
	evidence_at: "2026-11-01T10:00:00Z",
	evidence_kind: "slack_conversation",
	author: "extractor",
	pinned: false,
	state: "live" as const,
	created_at: "2026-11-01T10:00:00Z",
	batch: null,
	parent: null,
	thread: null,
	weight: 1,
	score: 0.5,
	...changes,
});

export const interaction = (
	first: string,
	second: string,
	thread: string | null,
) => ({
	first_id: first,
	second_id: second,
	weight: 1,
	kind: "answer",
	evidence_link: `https://slack.example/i-${first}-${second}-${thread}`,
	happened_at: "2026-11-01T10:00:00Z",
	thread,
	score: 0.25,
});

export const graph: ExpertiseGraphReply = {
	people: [person("p1", "Ann", ["eng"]), person("p2", "Bo", ["lab"])],
	topics: [
		{ name: "eng", parent: null, description: null },
		{ name: "eng/infra", parent: "eng", description: "Servers and deploys" },
	],
	assertions: [
		assertion("a1", "p1", "eng/infra", { relation: "owns" }),
		assertion("a2", "p1", "eng/infra"),
		assertion("a3", "p2", "eng/infra", {
			relation: "not_involved",
			pinned: true,
			author: "Bo",
			score: 1,
		}),
		assertion("r2", "p2", "eng", {
			state: "review",
			batch: "b1",
			created_at: "2026-11-02T10:00:00Z",
		}),
		assertion("r1", "p1", "eng", {
			state: "review",
			batch: "b1",
			created_at: "2026-11-02T09:00:00Z",
		}),
	],
	interactions: [
		interaction("p1", "p2", "https://slack.example/t1"),
		interaction("p1", "p2", "https://slack.example/t1"),
		interaction("p1", "p2", null),
	],
	merges: [
		{
			id: "m1",
			merged: "infra",
			kept: "eng/infra",
			similarity: 0.91,
			state: "proposed",
			proposed_at: "2026-11-03T10:00:00Z",
		},
	],
};

export async function readPage(base: string): Promise<ExpertisePage> {
	const response = await fetch(new URL("/api/expertise", base));
	expect(response.status).toBe(200);
	return (await response.json()) as ExpertisePage;
}

export async function pageWhere(
	base: string,
	accept: (page: ExpertisePage) => boolean,
): Promise<ExpertisePage> {
	while (true) {
		const page = await readPage(base);
		if (accept(page)) {
			return page;
		}
		await Bun.sleep(20);
	}
}

/** True once a read of the graph ended: the page has a factory, or the reason why it has none. */
export const served = (page: ExpertisePage) =>
	!page.refreshing &&
	(page.factory !== null ||
		page.notServed ||
		page.refused !== null ||
		page.unreachable);

export function postJson(base: string, path: string, body: unknown) {
	return fetch(new URL(path, base), {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});
}

/** The app with one hub that answers `answers`, the requests that it sent to the hub, and the configuration it starts with. */
export async function serveExpertise(
	answers: Answers,
	options: {
		config?: Record<string, unknown>;
		databasePath?: string;
		now?: () => Date;
	} = {},
) {
	const requests: FactoryRequest[] = [];
	const app = await serve(
		[],
		{ factories: [{ name: "work hub", url: hubUrl }], ...options.config },
		factoryFetch({ [hubUrl]: answers }, requests),
		{
			env: { GITHUB_TOKEN: "recorded-token" },
			...(options.databasePath === undefined
				? {}
				: { databasePath: options.databasePath }),
			...(options.now === undefined ? {} : { now: options.now }),
		},
	);
	return {
		...app,
		requests,
		graphReads: () =>
			requests.filter(
				(request) => new URL(request.url).pathname === "/expertise/graph",
			).length,
		posts: () =>
			requests
				.filter((request) => request.method === "POST")
				.map((request) => ({
					path: new URL(request.url).pathname,
					body: JSON.parse(request.body ?? "null") as unknown,
				})),
	};
}
