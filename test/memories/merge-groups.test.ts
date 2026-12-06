import { expect, test } from "bun:test";

import type { MemoryReviewAnswer } from "../../src/memories-page.ts";
import {
	type Answers,
	factoryFetch,
	type FactoryRequest,
	hub,
	hubUrl,
	serve,
} from "../support/factory.ts";
import { listing, listingPath, pageWhere, readJson } from "./_support.ts";

const reviewsPath = "/repos/acme/widget/memories/reviews";

const doneJob = {
	id: "rev-1",
	repo: "acme/widget",
	state: "done",
	error: null,
	findings: [
		{
			kind: "duplicate",
			memories: ["mem-conflict", "mem-unverified"],
			detail: "",
		},
		{ kind: "stale_path", memories: ["mem-verified"], detail: "src/gone.ts" },
	],
	counts: null,
	plan: null,
};

async function appWith(answers: Answers, requests: FactoryRequest[]) {
	const app = await serve(
		[],
		{ factories: [{ name: "work hub", url: hubUrl }] },
		factoryFetch(
			{ [hubUrl]: { ...hub, [listingPath]: listing, ...answers } },
			requests,
		),
		{ env: { GITHUB_TOKEN: "recorded-token" } },
	);
	await pageWhere(app.base, (found) => found.repos.length > 0);
	return app;
}

function startReview(base: string): Promise<Response> {
	return fetch(new URL("/api/memories/acme/widget/reviews", base), {
		method: "POST",
	});
}

test("a repo with no review has no suggested merge", async () => {
	const app = await appWith({}, []);
	try {
		const answer = await readJson<MemoryReviewAnswer>(
			app.base,
			"/api/memories/acme/widget/reviews/latest",
		);
		expect(answer).toEqual({
			state: "none",
			error: null,
			groups: [],
			progress: null,
		});
	} finally {
		await app.stop();
	}
});

test("a duplicates-only review gives each duplicate group of memories as a suggested merge", async () => {
	const requests: FactoryRequest[] = [];
	const app = await appWith(
		{
			[reviewsPath]: (_url: URL, method: string) =>
				method === "POST"
					? Response.json({ id: "rev-1" }, { status: 202 })
					: null,
			[`${reviewsPath}/rev-1`]: doneJob,
		},
		requests,
	);
	try {
		const started = await startReview(app.base);
		expect(started.status).toBe(202);
		const answer = await readJson<MemoryReviewAnswer>(
			app.base,
			"/api/memories/acme/widget/reviews/latest",
		);
		expect(answer.state).toBe("done");
		expect(answer.groups.map((group) => group.map((row) => row.id))).toEqual([
			["mem-conflict", "mem-unverified"],
		]);
		expect(answer.groups[0]?.[0]?.text).toBe(
			"Routes must keep the /api prefix",
		);

		const start = requests.find(
			(request) =>
				request.method === "POST" &&
				new URL(request.url).pathname === reviewsPath,
		);
		expect(JSON.parse(start?.body ?? "null")).toEqual({
			checks_only: true,
			duplicates_only: true,
		});
		const rows = requests.findLast(
			(request) => new URL(request.url).pathname === listingPath,
		);
		expect(new URL(rows?.url ?? "http://x").search).toBe("");
	} finally {
		await app.stop();
	}
});

test("a running review has no group yet, and gives how far its checks have got", async () => {
	const app = await appWith(
		{
			[reviewsPath]: (_url: URL, method: string) =>
				method === "POST"
					? Response.json({ id: "rev-1" }, { status: 202 })
					: null,
			[`${reviewsPath}/rev-1`]: {
				...doneJob,
				state: "running",
				findings: [],
				progress: { step: "checking", checked: 340, total: 1200 },
			},
		},
		[],
	);
	try {
		await startReview(app.base);
		const answer = await readJson<MemoryReviewAnswer>(
			app.base,
			"/api/memories/acme/widget/reviews/latest",
		);
		expect(answer).toEqual({
			state: "running",
			error: null,
			groups: [],
			progress: { step: "checking", checked: 340, total: 1200 },
		});
	} finally {
		await app.stop();
	}
});

test("a review that the factory refuses gives the reason of the factory", async () => {
	const app = await appWith(
		{
			[reviewsPath]: (_url: URL, method: string) =>
				method === "POST"
					? Response.json(
							{ error: "acme/widget has no clone that the daemon reads" },
							{ status: 400 },
						)
					: null,
		},
		[],
	);
	try {
		const response = await startReview(app.base);
		expect(response.status).toBe(422);
		expect(await response.json()).toEqual({
			error: "acme/widget has no clone that the daemon reads",
		});
	} finally {
		await app.stop();
	}
});
