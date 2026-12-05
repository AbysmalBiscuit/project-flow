import { expect, test } from "bun:test";

import type { ExpertAssertion } from "../../src/expertise-page.ts";
import { hub } from "../support/factory.ts";
import {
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
	"/expertise/batches/b1/release": (_url: URL, method: string) =>
		method === "POST" ? { batch: "b1", count: 2, state: "live" } : null,
	"/expertise/batches/b1/discard": (_url: URL, method: string) =>
		method === "POST" ? { batch: "b1", count: 2, state: "withdrawn" } : null,
};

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
		await fetch(new URL("/api/expertise/batches/b1/release", released.base), {
			method: "POST",
		});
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
		await fetch(new URL("/api/expertise/batches/b1/discard", discarded.base), {
			method: "POST",
		});
		const page = await readPage(discarded.base);
		expect(page.batches).toEqual([]);
		expect(await assertionsOf(discarded.base, "topic=eng")).toEqual([]);
	} finally {
		await discarded.stop();
	}
});
