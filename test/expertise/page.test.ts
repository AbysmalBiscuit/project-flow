import { expect, test } from "bun:test";

import type { ExpertAssertion } from "../../src/expertise-page.ts";
import { hub } from "../support/factory.ts";
import {
	graph,
	pageWhere,
	person,
	postJson,
	served,
	serveExpertise,
} from "./_support.ts";

async function assertionsOf(
	base: string,
	query: string,
): Promise<ExpertAssertion[]> {
	const response = await fetch(
		new URL(`/api/expertise/assertions?${query}`, base),
	);
	expect(response.status).toBe(200);
	return ((await response.json()) as { assertions: ExpertAssertion[] })
		.assertions;
}

test("the graph gives each person and topic with its score, the links of people and topics, the batches in review and the merge proposals", async () => {
	const app = await serveExpertise({ ...hub, "/expertise/graph": graph });
	try {
		const page = await pageWhere(app.base, served);
		expect(page.factory).toBe("work hub");
		expect(page.fetchedAt).not.toBeNull();
		expect(
			page.people.map((item) => [item.name, item.teams, item.score]),
		).toEqual([
			["Ann", ["eng"], 1],
			["Bo", ["lab"], 0],
		]);
		expect(page.topics.map((item) => [item.name, item.score])).toEqual([
			["eng", 0],
			["eng/infra", 1],
		]);
		expect(page.topicLinks).toEqual([
			{
				person: "p1",
				topic: "eng/infra",
				score: 1,
				pinned: false,
				notInvolved: false,
				relations: ["owns", "works_on"],
				count: 2,
			},
			{
				person: "p2",
				topic: "eng/infra",
				score: 0,
				pinned: true,
				notInvolved: true,
				relations: ["not_involved"],
				count: 1,
			},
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

test("a person gives each team of their teams list", async () => {
	const app = await serveExpertise({
		...hub,
		"/expertise/graph": {
			...graph,
			people: [
				person("p1", "Ann", ["software", "automation"]),
				person("p2", "Bo", []),
			],
		},
	});
	try {
		const page = await pageWhere(app.base, served);
		expect(page.people.map((item) => [item.name, item.teams])).toEqual([
			["Ann", ["software", "automation"]],
			["Bo", []],
		]);
	} finally {
		await app.stop();
	}
});

test("the assertions of a person or a topic give the id, the evidence and the score of each live assertion, best first", async () => {
	const app = await serveExpertise({ ...hub, "/expertise/graph": graph });
	try {
		await pageWhere(app.base, served);
		expect(await assertionsOf(app.base, "topic=eng%2Finfra")).toEqual([
			{
				id: "a3",
				person: "p2",
				personName: "Bo",
				topic: "eng/infra",
				relation: "not_involved",
				score: 1,
				pinned: true,
				link: "https://slack.example/a3",
				kind: "slack_conversation",
				author: "Bo",
				at: "2026-11-01T10:00:00Z",
			},
			expect.objectContaining({ id: "a1", relation: "owns", score: 0.5 }),
			expect.objectContaining({ id: "a2", relation: "works_on", score: 0.5 }),
		]);
		expect(
			(await assertionsOf(app.base, "person=p1")).map((row) => row.id),
		).toEqual(["a1", "a2"]);
		expect(await assertionsOf(app.base, "person=nobody")).toEqual([]);
	} finally {
		await app.stop();
	}
});

test("a release and a merge confirm go to the daemon that served the graph, the confirm as Lev", async () => {
	const app = await serveExpertise({
		...hub,
		"/expertise/graph": graph,
		"/expertise/batches": (_url: URL, method: string) =>
			method === "POST"
				? { batches: [{ batch: "b1", count: 2, state: "live", refused: [] }] }
				: null,
		"/expertise/merges/m1": (_url: URL, method: string) =>
			method === "POST" ? { merge: {}, moved: 0 } : null,
	});
	try {
		await pageWhere(app.base, served);
		const released = await postJson(app.base, "/api/expertise/batches", {
			verdicts: [{ batch: "b1", verdict: "release" }],
		});
		expect(released.status).toBe(200);
		const confirmed = await postJson(app.base, "/api/expertise/merges", {
			decisions: [{ id: "m1", decision: "confirm" }],
		});
		expect(confirmed.status).toBe(200);
		expect(app.posts()).toEqual([
			{
				path: "/expertise/batches",
				body: { verdicts: [{ batch: "b1", verdict: "release" }] },
			},
			{
				path: "/expertise/merges/m1",
				body: { decision: "confirm", decider: "lev" },
			},
		]);
	} finally {
		await app.stop();
	}
});

test("a merge decision that the daemon refuses gives the reason of the daemon", async () => {
	const app = await serveExpertise({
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
		const response = await postJson(app.base, "/api/expertise/merges", {
			decisions: [{ id: "m1", decision: "reject" }],
		});
		expect(await response.json()).toEqual({
			merges: [
				{ id: "m1", error: "the merge proposal m1 is already confirmed" },
			],
		});
	} finally {
		await app.stop();
	}
});

test("a daemon with no expertise store gives its reason, and a daemon with no graph route gives the not served note", async () => {
	const refusing = await serveExpertise({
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
	const old = await serveExpertise(hub);
	try {
		const page = await pageWhere(old.base, served);
		expect(page.notServed).toBe(true);
		expect(page.factory).toBeNull();
	} finally {
		await old.stop();
	}
});
