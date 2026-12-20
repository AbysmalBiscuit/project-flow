import { expect, test } from "bun:test";

import type {
	MemoryHistoryAnswer,
	MemoryHistoryReply,
	MemoryList,
} from "../../src/memories-page.ts";
import {
	type Answers,
	factoryFetch,
	type FactoryRequest,
	hub,
	hubUrl,
	serve,
} from "../support/factory.ts";
import {
	appWith,
	conflictingMemory,
	listing,
	listingPath,
	pageWhere,
	readJson,
	serveAt,
	unverifiedMemory,
} from "./_support.ts";

const historyAfterVote: MemoryHistoryReply = {
	memory: unverifiedMemory,
	changes: [],
	evidence: [
		{
			memory_id: "mem-unverified",
			kind: "voted_for",
			event: "vote lev",
			run_id: null,
			ticket: null,
			created_at: "2026-10-25T10:00:00Z",
		},
	],
};

const conflictHistory: MemoryHistoryReply = {
	memory: conflictingMemory,
	changes: [
		{
			memory_id: "mem-conflict",
			previous: "unverified",
			state: "verified",
			created_at: "2026-10-23T12:00:00Z",
		},
		{
			memory_id: "mem-conflict",
			previous: "verified",
			state: "conflicting",
			created_at: "2026-10-24T08:00:00Z",
		},
	],
	evidence: [
		{
			memory_id: "mem-conflict",
			kind: "cited",
			event: "run run-40 cited the memory",
			run_id: "run-40",
			ticket: "acme/widget#40",
			created_at: "2026-10-23T09:00:00Z",
		},
		{
			memory_id: "mem-conflict",
			kind: "voted_against",
			event: "vote ana",
			run_id: null,
			ticket: null,
			created_at: "2026-10-24T09:00:00Z",
		},
	],
};

test("the repo list reads the count of each state of a repo from the factory listing", async () => {
	const requests: FactoryRequest[] = [];
	const app = await serve(
		[],
		{ factories: [{ name: "work hub", url: hubUrl }] },
		factoryFetch({ [hubUrl]: { ...hub, [listingPath]: listing } }, requests),
		{ env: { GITHUB_TOKEN: "recorded-token" } },
	);
	try {
		const page = await pageWhere(
			app.base,
			(found) => (found.repos[0]?.total ?? 0) > 0,
		);
		expect(page.repos).toEqual([
			{
				repo: "acme/widget",
				factory: "work hub",
				total: 3,
				counts: {
					conflicting: 1,
					unverified: 1,
					verified: 1,
					suppressed: 0,
					superseded: 0,
				},
				notServed: false,
				unreachable: false,
			},
		]);
		const reads = requests.filter(
			(request) => new URL(request.url).pathname === listingPath,
		);
		expect(new URL(reads[0]?.url ?? "http://x").search).toBe(
			"?limit=1&offset=0",
		);
	} finally {
		await app.stop();
	}
});

test("one page of the memories of a repo goes to the factory with its filters and comes back with the votes", async () => {
	const requests: FactoryRequest[] = [];
	const app = await serve(
		[],
		{ factories: [{ name: "work hub", url: hubUrl }] },
		factoryFetch({ [hubUrl]: { ...hub, [listingPath]: listing } }, requests),
		{ env: { GITHUB_TOKEN: "recorded-token" } },
	);
	try {
		await pageWhere(app.base, (found) => found.repos.length > 0);
		const list = await readJson<MemoryList>(
			app.base,
			"/api/memories/acme/widget?state=suppressed&kind=lesson&text=pin&page=2",
		);
		expect(list.total).toBe(3);
		expect(list.counts).toEqual(listing.counts);
		expect(list.notServed).toBe(false);
		expect(list.rows.map((row) => row.id)).toEqual([
			"mem-conflict",
			"mem-verified",
			"mem-unverified",
		]);
		expect(list.rows.map((row) => [row.votesFor, row.votesAgainst])).toEqual([
			[0, 0],
			[1, 1],
			[0, 0],
		]);
		const read = requests.findLast(
			(request) => new URL(request.url).pathname === listingPath,
		);
		expect(new URL(read?.url ?? "http://x").search).toBe(
			"?state=suppressed&kind=lesson&text=pin&limit=20&offset=40",
		);
	} finally {
		await app.stop();
	}
});

test("a read of every match asks the factory for no page, so it gives each memory at once", async () => {
	const requests: FactoryRequest[] = [];
	const app = await appWith({}, requests);
	try {
		const list = await readJson<MemoryList>(
			app.base,
			"/api/memories/acme/widget?text=pin&page=all",
		);
		expect(list.rows).toHaveLength(3);
		const read = requests.findLast(
			(request) => new URL(request.url).pathname === listingPath,
		);
		expect(new URL(read?.url ?? "http://x").search).toBe("?text=pin");
	} finally {
		await app.stop();
	}
});

test("a memory list query that does not read gets 400", async () => {
	const app = await serveAt({ ...hub, [listingPath]: listing });
	try {
		await pageWhere(app.base, (found) => found.repos.length > 0);
		const response = await fetch(
			new URL("/api/memories/acme/widget?page=-1", app.base),
		);
		expect(response.status).toBe(400);
	} finally {
		await app.stop();
	}
});

test("a vote goes to the daemon and gives the history with the new evidence record", async () => {
	const requests: FactoryRequest[] = [];
	const answers: Answers = {
		...hub,
		[listingPath]: listing,
		"/repos/acme/widget/memories/mem-unverified/votes": (
			_url: URL,
			method: string,
		) => (method === "POST" ? historyAfterVote : null),
	};
	const app = await serve(
		[],
		{ factories: [{ name: "work hub", url: hubUrl }] },
		factoryFetch({ [hubUrl]: answers }, requests),
		{ env: { GITHUB_TOKEN: "recorded-token" } },
	);
	try {
		await pageWhere(app.base, (found) => found.repos.length > 0);
		const response = await fetch(
			new URL("/api/memories/acme/widget/mem-unverified/votes", app.base),
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ stance: "for" }),
			},
		);
		expect(response.status).toBe(200);
		const answer = (await response.json()) as MemoryHistoryAnswer;
		expect(answer.evidence.at(-1)).toEqual({
			kind: "voted_for",
			event: "vote lev",
			runId: null,
			ticket: null,
			at: "2026-10-25T10:00:00Z",
		});
		expect(answer.memory?.votesFor).toBe(1);

		const posts = requests.filter((request) => request.method === "POST");
		expect(posts.map((request) => new URL(request.url).pathname)).toEqual([
			"/repos/acme/widget/memories/mem-unverified/votes",
		]);
		expect(JSON.parse(posts[0]?.body ?? "null")).toEqual({
			voter: "lev",
			stance: "for",
		});
	} finally {
		await app.stop();
	}
});

test("a vote that the factory refuses gives the reason of the factory", async () => {
	const requests: FactoryRequest[] = [];
	const answers: Answers = {
		...hub,
		[listingPath]: listing,
		"/repos/acme/widget/memories/mem-unverified/votes": (
			_url: URL,
			method: string,
		) =>
			method === "POST"
				? Response.json(
						{ error: "the repo of acme/widget does not opt in to memory" },
						{ status: 403 },
					)
				: null,
	};
	const app = await serve(
		[],
		{ factories: [{ name: "work hub", url: hubUrl }] },
		factoryFetch({ [hubUrl]: answers }, requests),
		{ env: { GITHUB_TOKEN: "recorded-token" } },
	);
	try {
		await pageWhere(app.base, (found) => found.repos.length > 0);
		const response = await fetch(
			new URL("/api/memories/acme/widget/mem-unverified/votes", app.base),
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ stance: "against" }),
			},
		);
		expect(response.status).toBe(422);
		expect(await response.json()).toEqual({
			error: "the repo of acme/widget does not opt in to memory",
		});
	} finally {
		await app.stop();
	}
});

test("the history of one memory gives its state changes and its evidence, oldest first", async () => {
	const app = await serveAt({
		...hub,
		[listingPath]: listing,
		"/repos/acme/widget/memories/mem-conflict": conflictHistory,
	});
	try {
		await pageWhere(app.base, (found) => found.repos.length > 0);
		const answer = await readJson<MemoryHistoryAnswer>(
			app.base,
			"/api/memories/acme/widget/mem-conflict",
		);
		expect(answer.notServed).toBe(false);
		expect(answer.changes).toEqual([
			{
				previous: "unverified",
				state: "verified",
				at: "2026-10-23T12:00:00Z",
			},
			{
				previous: "verified",
				state: "conflicting",
				at: "2026-10-24T08:00:00Z",
			},
		]);
		expect(answer.evidence).toEqual([
			{
				kind: "cited",
				event: "run run-40 cited the memory",
				runId: "run-40",
				ticket: "acme/widget#40",
				at: "2026-10-23T09:00:00Z",
			},
			{
				kind: "voted_against",
				event: "vote ana",
				runId: null,
				ticket: null,
				at: "2026-10-24T09:00:00Z",
			},
		]);
	} finally {
		await app.stop();
	}
});

test("a factory with no memory route gets the not served note", async () => {
	const app = await serveAt(hub);
	try {
		const page = await pageWhere(app.base, (found) => found.repos.length > 0);
		const [repo] = page.repos;
		expect(repo?.notServed).toBe(true);
		expect(repo?.total).toBe(0);

		const answer = await readJson<MemoryHistoryAnswer>(
			app.base,
			"/api/memories/acme/widget/mem-missing",
		);
		expect(answer.notServed).toBe(true);
		expect(answer.memory).toBeNull();

		const list = await readJson<MemoryList>(
			app.base,
			"/api/memories/acme/widget",
		);
		expect(list.notServed).toBe(true);
		expect(list.rows).toEqual([]);
	} finally {
		await app.stop();
	}
});
