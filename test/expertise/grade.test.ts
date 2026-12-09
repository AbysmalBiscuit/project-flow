import { expect, test } from "bun:test";

import type { ExpertAssertion } from "../../src/expertise-page.ts";
import { hub } from "../support/factory.ts";
import {
	assertion,
	graph,
	pageWhere,
	postJson,
	readPage,
	served,
	serveExpertise,
} from "./_support.ts";

const lev = { slackMemberId: "U-lev" };

const daemon = {
	...hub,
	"/expertise/graph": graph,
	"/expertise/corrections": (_url: URL, method: string) =>
		method === "POST" ? Response.json({ id: "c1" }, { status: 201 }) : null,
	"/expertise/withdrawals": (_url: URL, method: string) =>
		method === "POST" ? { id: "a2" } : null,
	"/expertise/batches": movedAs({}),
};

type Verdicts = { verdicts: { batch: string; verdict: string }[] };

/** A daemon `POST /expertise/batches` that moves each batch of the call, and refuses the topics that `refused` names for a batch. */
function movedAs(refused: Record<string, { topic: string; reason: string }[]>) {
	return (_url: URL, method: string, body?: string) => {
		if (method !== "POST" || body === undefined) {
			return null;
		}
		const { verdicts } = JSON.parse(body) as Verdicts;
		return {
			batches: verdicts.map(({ batch, verdict }) => ({
				batch,
				count: 2 - (refused[batch]?.length ?? 0),
				state: verdict === "release" ? "live" : "withdrawn",
				refused: refused[batch] ?? [],
			})),
		};
	};
}

const twoBatches = {
	...graph,
	assertions: [
		...graph.assertions,
		assertion("r3", "p1", "eng/infra", {
			state: "review",
			batch: "b2",
			created_at: "2026-11-02T11:00:00Z",
		}),
	],
};

const verdictsOf = (batches: string[], verdict: string) => ({
	verdicts: batches.map((batch) => ({ batch, verdict })),
});

async function assertionsOf(
	base: string,
	query: string,
): Promise<ExpertAssertion[]> {
	const response = await fetch(
		new URL(`/api/expertise/assertions?${query}`, base),
	);
	return ((await response.json()) as { assertions: ExpertAssertion[] })
		.assertions;
}

test("a correction pins the assertion as the Slack member of the settings, and the page shows it with no new read", async () => {
	const app = await serveExpertise(daemon, { config: lev });
	try {
		await pageWhere(app.base, served);
		const response = await postJson(app.base, "/api/expertise/corrections", {
			person: "p2",
			relation: "works_on",
			topic: "eng/infra",
		});
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ id: "c1" });
		expect(app.posts()).toEqual([
			{
				path: "/expertise/corrections",
				body: {
					author: "U-lev",
					person: "U-p2",
					relation: "works_on",
					topic: "eng/infra",
					evidence_link: "project-flow",
				},
			},
		]);
		expect(await assertionsOf(app.base, "person=p2")).toContainEqual(
			expect.objectContaining({
				id: "c1",
				relation: "works_on",
				topic: "eng/infra",
				pinned: true,
				score: 1,
				author: "U-lev",
			}),
		);
		expect(app.graphReads()).toBe(1);
	} finally {
		await app.stop();
	}
});

test("a withdrawal goes to the daemon as the Slack member of the settings, and the page drops the assertion", async () => {
	const app = await serveExpertise(daemon, { config: lev });
	try {
		await pageWhere(app.base, served);
		const response = await fetch(
			new URL("/api/expertise/assertions/a2/withdraw", app.base),
			{ method: "POST" },
		);
		expect(response.status).toBe(200);
		expect(app.posts()).toEqual([
			{ path: "/expertise/withdrawals", body: { author: "U-lev", id: "a2" } },
		]);
		expect(
			(await assertionsOf(app.base, "person=p1")).map((row) => row.id),
		).toEqual(["a1"]);
		const page = await readPage(app.base);
		expect(page.topicLinks[0]).toMatchObject({ person: "p1", score: 0.5 });
	} finally {
		await app.stop();
	}
});

test("a correction with no Slack member in the settings sends nothing and says what to set", async () => {
	const app = await serveExpertise(daemon);
	try {
		const page = await pageWhere(app.base, served);
		expect(page.author).toBeNull();
		const response = await postJson(app.base, "/api/expertise/corrections", {
			person: "p2",
			relation: "works_on",
			topic: "eng/infra",
		});
		expect(response.status).toBe(422);
		expect(await response.json()).toEqual({
			error:
				"Set your Slack member ID in Settings, Factories, to correct the expertise graph.",
		});
		expect(app.posts()).toEqual([]);
	} finally {
		await app.stop();
	}
});

test("a released batch shows its assertions as live, and a discarded batch leaves the page", async () => {
	const released = await serveExpertise(daemon, { config: lev });
	try {
		await pageWhere(released.base, served);
		const response = await postJson(
			released.base,
			"/api/expertise/batches",
			verdictsOf(["b1"], "release"),
		);
		expect(response.status).toBe(200);
		expect(released.posts()).toEqual([
			{ path: "/expertise/batches", body: verdictsOf(["b1"], "release") },
		]);
		const page = await readPage(released.base);
		expect(page.batches).toEqual([]);
		expect(
			(await assertionsOf(released.base, "topic=eng")).map((row) => row.id),
		).toEqual(["r1", "r2"]);
	} finally {
		await released.stop();
	}
	const discarded = await serveExpertise(daemon, { config: lev });
	try {
		await pageWhere(discarded.base, served);
		await postJson(
			discarded.base,
			"/api/expertise/batches",
			verdictsOf(["b1"], "discard"),
		);
		const page = await readPage(discarded.base);
		expect(page.batches).toEqual([]);
		expect(await assertionsOf(discarded.base, "topic=eng")).toEqual([]);
	} finally {
		await discarded.stop();
	}
});

test("the verdicts of many batches go to the daemon in one call, and the page drops every batch", async () => {
	const app = await serveExpertise(
		{ ...daemon, "/expertise/graph": twoBatches },
		{ config: lev },
	);
	try {
		await pageWhere(app.base, served);
		const response = await postJson(
			app.base,
			"/api/expertise/batches",
			verdictsOf(["b1", "b2"], "release"),
		);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			batches: [
				{ batch: "b1", count: 2, state: "live", refused: [] },
				{ batch: "b2", count: 2, state: "live", refused: [] },
			],
		});
		expect(app.posts()).toEqual([
			{
				path: "/expertise/batches",
				body: verdictsOf(["b1", "b2"], "release"),
			},
		]);
		expect((await readPage(app.base)).batches).toEqual([]);
		expect(
			(await assertionsOf(app.base, "topic=eng/infra")).map((row) => row.id),
		).toContain("r3");
	} finally {
		await app.stop();
	}
});

test("a release of more batches than one daemon call takes goes out in calls of fifty", async () => {
	const batches = Array.from({ length: 120 }, (_, index) => `b${index}`);
	const app = await serveExpertise(
		{
			...daemon,
			"/expertise/graph": {
				...graph,
				assertions: batches.map((batch) =>
					assertion(`r-${batch}`, "p1", "eng", { state: "review", batch }),
				),
			},
		},
		{ config: lev },
	);
	try {
		await pageWhere(app.base, served);
		const response = await postJson(
			app.base,
			"/api/expertise/batches",
			verdictsOf(batches, "discard"),
		);
		expect(response.status).toBe(200);
		expect(
			((await response.json()) as Verdicts & { batches: unknown[] }).batches,
		).toHaveLength(120);
		expect(app.posts().map((post) => post.body)).toEqual([
			verdictsOf(batches.slice(0, 50), "discard"),
			verdictsOf(batches.slice(50, 100), "discard"),
			verdictsOf(batches.slice(100), "discard"),
		]);
		expect((await readPage(app.base)).batches).toEqual([]);
	} finally {
		await app.stop();
	}
});

test("a release names each topic the daemon refused, and the page drops the refused assertions", async () => {
	const refusal = { topic: "eng", reason: "generic_word" };
	const app = await serveExpertise(
		{
			...daemon,
			"/expertise/graph": twoBatches,
			"/expertise/batches": movedAs({ b1: [refusal] }),
		},
		{ config: lev },
	);
	try {
		await pageWhere(app.base, served);
		const response = await postJson(
			app.base,
			"/api/expertise/batches",
			verdictsOf(["b1", "b2"], "release"),
		);
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			batches: [{ batch: "b1", refused: [refusal] }, { batch: "b2" }],
		});
		expect((await readPage(app.base)).batches).toEqual([]);
		expect(await assertionsOf(app.base, "topic=eng")).toEqual([]);
	} finally {
		await app.stop();
	}
});

test("a batch verdict body with no batch sends nothing", async () => {
	const app = await serveExpertise(daemon, { config: lev });
	try {
		await pageWhere(app.base, served);
		const response = await postJson(app.base, "/api/expertise/batches", {
			verdicts: [],
		});
		expect(response.status).toBe(400);
		expect(app.posts()).toEqual([]);
	} finally {
		await app.stop();
	}
});
