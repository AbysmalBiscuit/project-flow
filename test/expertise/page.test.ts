import { expect, test } from "bun:test";

import type {
	ExpertiseGraphReply,
	ExpertisePage,
} from "../../src/expertise-page.ts";
import { serveHub } from "../insights/_support.ts";
import {
	type Answers,
	factoryFetch,
	type FactoryRequest,
	hub,
	hubUrl,
	serve,
} from "../support/factory.ts";

const person = (id: string, name: string, team: string | null) => ({
	id,
	directory_id: `d-${id}`,
	name,
	role: null,
	team,
	slack_id: `U-${id}`,
	email: null,
	github_login: null,
	forgejo_login: null,
	linear_user_id: null,
	left_at: null,
	left_by: null,
});

const assertion = (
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

const interaction = (first: string, second: string, thread: string | null) => ({
	first_id: first,
	second_id: second,
	weight: 1,
	kind: "answer",
	evidence_link: `https://slack.example/i-${first}-${second}-${thread}`,
	happened_at: "2026-11-01T10:00:00Z",
	thread,
	score: 0.25,
});

const graph: ExpertiseGraphReply = {
	people: [person("p1", "Ann", "eng"), person("p2", "Bo", "lab")],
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

async function readPage(base: string): Promise<ExpertisePage> {
	const response = await fetch(new URL("/api/expertise", base));
	expect(response.status).toBe(200);
	return (await response.json()) as ExpertisePage;
}

async function pageWhere(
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

const served = (page: ExpertisePage) =>
	page.factory !== null || page.notServed || page.refused !== null;

test("the graph gives each person and topic with its score, the links of people and topics, the batches in review and the merge proposals", async () => {
	const app = await serveHub({ ...hub, "/expertise/graph": graph });
	try {
		const page = await pageWhere(app.base, served);
		expect(page.factory).toBe("work hub");
		expect(
			page.people.map((item) => [item.name, item.team, item.score]),
		).toEqual([
			["Ann", "eng", 1],
			["Bo", "lab", 0],
		]);
		expect(page.topics.map((item) => [item.name, item.score])).toEqual([
			["eng", 0],
			["eng/infra", 1],
		]);
		expect(page.topicLinks).toMatchObject([
			{
				person: "p1",
				topic: "eng/infra",
				score: 1,
				notInvolved: false,
				relations: ["owns", "works_on"],
			},
			{ person: "p2", topic: "eng/infra", score: 0, notInvolved: true },
		]);
		expect(page.personLinks).toEqual([
			{ first: "p1", second: "p2", score: 0.75, interactions: 3, threads: 1 },
		]);
		expect(page.batches).toMatchObject([
			{
				batch: "b1",
				createdAt: "2026-11-02T09:00:00Z",
				assertions: [
					{ id: "r1", personName: "Ann", topic: "eng" },
					{ id: "r2", personName: "Bo", topic: "eng" },
				],
			},
		]);
		expect(page.merges).toEqual([
			{
				id: "m1",
				merged: "infra",
				kept: "eng/infra",
				similarity: 0.91,
				proposedAt: "2026-11-03T10:00:00Z",
				mergedCount: 0,
				keptCount: 3,
			},
		]);
	} finally {
		await app.stop();
	}
});

test("a release and a merge confirm go to the daemon that served the graph, the confirm as Lev", async () => {
	const requests: FactoryRequest[] = [];
	const answers: Answers = {
		...hub,
		"/expertise/graph": graph,
		"/expertise/batches/b1/release": (_url: URL, method: string) =>
			method === "POST" ? { batch: "b1", count: 2, state: "live" } : null,
		"/expertise/merges/m1": (_url: URL, method: string) =>
			method === "POST" ? { merge: {}, moved: 0 } : null,
	};
	const app = await serve(
		[],
		{ factories: [{ name: "work hub", url: hubUrl }] },
		factoryFetch({ [hubUrl]: answers }, requests),
		{ env: { GITHUB_TOKEN: "recorded-token" } },
	);
	try {
		await pageWhere(app.base, served);
		const released = await fetch(
			new URL("/api/expertise/batches/b1/release", app.base),
			{ method: "POST" },
		);
		expect(released.status).toBe(200);
		const confirmed = await fetch(
			new URL("/api/expertise/merges/m1", app.base),
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ decision: "confirm" }),
			},
		);
		expect(confirmed.status).toBe(200);

		const posts = requests.filter((request) => request.method === "POST");
		expect(posts.map((request) => new URL(request.url).pathname)).toEqual([
			"/expertise/batches/b1/release",
			"/expertise/merges/m1",
		]);
		expect(JSON.parse(posts[1]?.body ?? "null")).toEqual({
			decision: "confirm",
			decider: "lev",
		});
	} finally {
		await app.stop();
	}
});

test("a merge decision that the daemon refuses gives the reason of the daemon", async () => {
	const app = await serveHub({
		...hub,
		"/expertise/graph": graph,
		"/expertise/merges/m1": (_url: URL, method: string) =>
			method === "POST"
				? Response.json(
						{ error: "the merge proposal m1 is already confirmed" },
						{ status: 400 },
					)
				: null,
	});
	try {
		await pageWhere(app.base, served);
		const response = await fetch(
			new URL("/api/expertise/merges/m1", app.base),
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ decision: "reject" }),
			},
		);
		expect(response.status).toBe(422);
		expect(await response.json()).toEqual({
			error: "the merge proposal m1 is already confirmed",
		});
	} finally {
		await app.stop();
	}
});

test("a daemon with no expertise store gives its reason, and a daemon with no graph route gives the not served note", async () => {
	const refusing = await serveHub({
		...hub,
		"/expertise/graph": Response.json(
			{ error: "no central store holds the expertise graph" },
			{ status: 400 },
		),
	});
	try {
		const page = await pageWhere(refusing.base, served);
		expect(page.refused).toBe("no central store holds the expertise graph");
		expect(page.people).toEqual([]);
	} finally {
		await refusing.stop();
	}
	const old = await serveHub(hub);
	try {
		const page = await pageWhere(old.base, served);
		expect(page.notServed).toBe(true);
		expect(page.factory).toBeNull();
	} finally {
		await old.stop();
	}
});
