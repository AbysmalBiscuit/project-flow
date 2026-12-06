import { expect, test } from "bun:test";

import type { MemorySynthesisAnswer } from "../../src/memories-page.ts";
import type { FactoryRequest } from "../support/factory.ts";
import { appWith, readJson } from "./_support.ts";

const reviewsPath = "/repos/acme/widget/memories/reviews";

function startSynthesis(base: string, memories: string[]): Promise<Response> {
	return fetch(new URL("/api/memories/acme/widget/syntheses", base), {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ memories }),
	});
}

test("a synthesis sends the chosen memories to the factory and answers its claims", async () => {
	const requests: FactoryRequest[] = [];
	const app = await appWith(
		{
			[reviewsPath]: (_url: URL, method: string) =>
				method === "POST"
					? Response.json({ id: "syn-1" }, { status: 202 })
					: null,
			[`${reviewsPath}/syn-1`]: {
				id: "syn-1",
				repo: "acme/widget",
				state: "done",
				error: null,
				findings: [],
				counts: null,
				plan: null,
				progress: null,
				claims: [
					{
						text: "Pin the lockfile before a release",
						memories: ["mem-a", "mem-b"],
					},
				],
			},
		},
		requests,
	);
	try {
		const started = await startSynthesis(app.base, ["mem-a", "mem-b"]);
		expect(started.status).toBe(202);
		expect(await started.json()).toEqual({ id: "syn-1" });

		const factoryStart = requests.find(
			(request) =>
				request.method === "POST" &&
				new URL(request.url).pathname === reviewsPath,
		);
		expect(JSON.parse(factoryStart?.body ?? "null")).toEqual({
			checks_only: true,
			merge: ["mem-a", "mem-b"],
		});

		const answer = await readJson<MemorySynthesisAnswer>(
			app.base,
			"/api/memories/acme/widget/syntheses/syn-1",
		);
		expect(answer).toEqual({
			state: "done",
			error: null,
			claims: [
				{
					text: "Pin the lockfile before a release",
					memories: ["mem-a", "mem-b"],
				},
			],
		});
	} finally {
		await app.stop();
	}
});

test("a running synthesis has no claim yet", async () => {
	const app = await appWith(
		{
			[reviewsPath]: (_url: URL, method: string) =>
				method === "POST"
					? Response.json({ id: "syn-1" }, { status: 202 })
					: null,
			[`${reviewsPath}/syn-1`]: {
				id: "syn-1",
				repo: "acme/widget",
				state: "running",
				error: null,
				findings: [],
				counts: null,
				plan: null,
				progress: { step: "judging", checked: 2, total: 2 },
				claims: null,
			},
		},
		[],
	);
	try {
		await startSynthesis(app.base, ["mem-a", "mem-b"]);
		const answer = await readJson<MemorySynthesisAnswer>(
			app.base,
			"/api/memories/acme/widget/syntheses/syn-1",
		);
		expect(answer).toEqual({ state: "running", error: null, claims: [] });
	} finally {
		await app.stop();
	}
});

test("a synthesis of fewer than two memories is refused", async () => {
	const requests: FactoryRequest[] = [];
	const app = await appWith({}, requests);
	try {
		const response = await startSynthesis(app.base, ["mem-a"]);
		expect(response.status).toBe(400);
		expect(
			requests.some(
				(request) =>
					request.method === "POST" &&
					new URL(request.url).pathname === reviewsPath,
			),
		).toBe(false);
	} finally {
		await app.stop();
	}
});
