import { expect, test } from "bun:test";

import { hub } from "../support/factory.ts";
import { answerAfter, shortLimits } from "../support/limits.ts";
import {
	graph,
	pageWhere,
	postJson,
	readPage,
	served,
	serveExpertise,
} from "./_support.ts";

test("a merge confirm waits for a daemon that takes longer than the limit of a factory request", async () => {
	const app = await serveExpertise({
		...hub,
		"/expertise/graph": graph,
		"/expertise/merges/m1": (
			_url: URL,
			_method: string,
			_body?: string,
			signal?: AbortSignal | null,
		) => answerAfter(60, { merge: {}, moved: 0 }, signal),
	});
	await pageWhere(app.base, served);
	const limits = shortLimits();
	try {
		const response = await postJson(app.base, "/api/expertise/merges", {
			decisions: [{ id: "m1", decision: "confirm" }],
		});
		expect(response.status).toBe(200);
	} finally {
		limits.mockRestore();
		await app.stop();
	}
});

test("a graph read that a merge decision overlaps runs again, so the page does not show the decided proposal", async () => {
	const reads: ((body: unknown) => void)[] = [];
	const app = await serveExpertise({
		...hub,
		"/expertise/graph": () =>
			new Promise((resolve) => {
				reads.push(resolve);
			}),
		"/expertise/merges/m1": { merge: {}, moved: 0 },
	});
	const readStarted = async (count: number) => {
		while (reads.length < count) {
			await Bun.sleep(5);
		}
	};
	try {
		await pageWhere(app.base, (page) => page.refreshing);
		await readStarted(1);
		reads[0]?.(graph);
		await pageWhere(app.base, served);
		await postJson(app.base, "/api/expertise/refresh", {});
		await readStarted(2);
		const decided = await postJson(app.base, "/api/expertise/merges", {
			decisions: [{ id: "m1", decision: "reject" }],
		});
		expect(decided.status).toBe(200);
		reads[1]?.(graph);
		await readStarted(3);
		expect((await readPage(app.base)).merges).toEqual([]);
		reads[2]?.({ ...graph, merges: [] });
		expect((await pageWhere(app.base, served)).merges).toEqual([]);
	} finally {
		for (const answer of reads) {
			answer(graph);
		}
		await app.stop();
	}
}, 3_000);

const threeMerges = {
	...graph,
	merges: ["m1", "m2", "m3"].map((id) => ({
		id,
		merged: `${id} merged`,
		kept: "eng/infra",
		similarity: 0.9,
		state: "proposed",
		proposed_at: "2026-11-03T10:00:00Z",
	})),
};

const confirmAll = {
	decisions: ["m1", "m2", "m3"].map((id) => ({ id, decision: "confirm" })),
};

test("many merge decisions go to the daemon one at a time, and a refused one gives its reason and does not stop the others", async () => {
	let open = 0;
	let most = 0;
	const decided = async () => {
		open += 1;
		most = Math.max(most, open);
		await Bun.sleep(10);
		open -= 1;
		return { merge: {}, moved: 0 };
	};
	const app = await serveExpertise({
		...hub,
		"/expertise/graph": threeMerges,
		"/expertise/merges/m1": decided,
		"/expertise/merges/m2": Response.json(
			{ error: "the topic m2 merged is gone" },
			{ status: 400 },
		),
		"/expertise/merges/m3": decided,
	});
	try {
		await pageWhere(app.base, served);
		const response = await postJson(
			app.base,
			"/api/expertise/merges",
			confirmAll,
		);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			merges: [
				{ id: "m1", error: null },
				{ id: "m2", error: "the topic m2 merged is gone" },
				{ id: "m3", error: null },
			],
		});
		expect(app.posts().map((post) => post.path)).toEqual([
			"/expertise/merges/m1",
			"/expertise/merges/m2",
			"/expertise/merges/m3",
		]);
		expect(most).toBe(1);
		await pageWhere(app.base, served);
		expect(app.graphReads()).toBe(2);
	} finally {
		await app.stop();
	}
});

test("a merge decision with no answer in time says that it may still apply, reads the graph again, and stops the decisions after it", async () => {
	let applied = false;
	const app = await serveExpertise({
		...hub,
		"/expertise/graph": () =>
			applied ? { ...threeMerges, merges: [] } : threeMerges,
		"/expertise/merges/m1": (
			_url: URL,
			_method: string,
			_body?: string,
			signal?: AbortSignal | null,
		) => {
			applied = true;
			return answerAfter(60_000, {}, signal);
		},
	});
	await pageWhere(app.base, served);
	const limits = shortLimits();
	try {
		const response = await postJson(
			app.base,
			"/api/expertise/merges",
			confirmAll,
		);
		expect(await response.json()).toEqual({
			merges: [
				{ id: "m1", error: expect.stringContaining("may still apply") },
				{ id: "m2", error: expect.stringContaining("Not sent") },
				{ id: "m3", error: expect.stringContaining("Not sent") },
			],
		});
		expect(app.posts()).toHaveLength(1);
		const page = await pageWhere(
			app.base,
			(next) => served(next) && next.merges.length === 0,
		);
		expect(page.unreachable).toBe(false);
	} finally {
		limits.mockRestore();
		await app.stop();
	}
});

test("a confirm that keeps the other topic names it to the daemon, and a reject takes no kept topic", async () => {
	const app = await serveExpertise({
		...hub,
		"/expertise/graph": graph,
		"/expertise/merges/m1": { merge: {}, moved: 0 },
	});
	try {
		await pageWhere(app.base, served);
		const rejected = await postJson(app.base, "/api/expertise/merges", {
			decisions: [{ id: "m1", decision: "reject", kept: "infra" }],
		});
		expect(rejected.status).toBe(400);
		const confirmed = await postJson(app.base, "/api/expertise/merges", {
			decisions: [{ id: "m1", decision: "confirm", kept: "infra" }],
		});
		expect(await confirmed.json()).toEqual({
			merges: [{ id: "m1", error: null }],
		});
		expect(app.posts()).toEqual([
			{
				path: "/expertise/merges/m1",
				body: { decision: "confirm", decider: "lev", kept: "infra" },
			},
		]);
	} finally {
		await app.stop();
	}
});

test("a daemon that does not know the kept topic gives a reason that says to update it", async () => {
	const app = await serveExpertise({
		...hub,
		"/expertise/graph": graph,
		"/expertise/merges/m1": Response.json(
			{ error: "Object contains unknown field `kept`" },
			{ status: 400 },
		),
	});
	try {
		await pageWhere(app.base, served);
		const response = await postJson(app.base, "/api/expertise/merges", {
			decisions: [{ id: "m1", decision: "confirm", kept: "infra" }],
		});
		expect(await response.json()).toEqual({
			merges: [{ id: "m1", error: expect.stringContaining("Update workcell") }],
		});
	} finally {
		await app.stop();
	}
});
