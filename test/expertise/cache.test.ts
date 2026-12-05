import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { hub } from "../support/factory.ts";
import {
	graph,
	pageWhere,
	readPage,
	served,
	serveExpertise,
} from "./_support.ts";

const start = Date.parse("2026-11-05T10:00:00Z");

test("a second start serves the stored graph and does not read it again while it is fresh", async () => {
	const root = await mkdtemp(join(tmpdir(), "project-flow-expertise-"));
	const databasePath = join(root, "store.sqlite");
	try {
		const first = await serveExpertise(
			{ ...hub, "/expertise/graph": graph },
			{ databasePath },
		);
		try {
			await pageWhere(first.base, served);
		} finally {
			await first.stop();
		}
		const second = await serveExpertise(hub, { databasePath });
		try {
			const page = await readPage(second.base);
			expect(page.factory).toBe("work hub");
			expect(page.refreshing).toBe(false);
			expect(page.people.map((person) => person.name)).toEqual(["Ann", "Bo"]);
			expect(second.graphReads()).toBe(0);
		} finally {
			await second.stop();
		}
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("the page says that a read runs while the daemon has not answered yet", async () => {
	let answer: (body: unknown) => void = () => {};
	const answered = new Promise((resolve) => {
		answer = resolve;
	});
	const app = await serveExpertise({
		...hub,
		"/expertise/graph": () => answered,
	});
	try {
		const waiting = await pageWhere(app.base, (page) => page.refreshing);
		expect(waiting.factory).toBeNull();
		answer(graph);
		const page = await pageWhere(app.base, served);
		expect(page.factory).toBe("work hub");
	} finally {
		answer(graph);
		await app.stop();
	}
});

test("a read of the page reads the graph again once the stored graph is older than 15 minutes", async () => {
	let offset = 0;
	const app = await serveExpertise(
		{ ...hub, "/expertise/graph": graph },
		{ now: () => new Date(start + offset) },
	);
	try {
		await pageWhere(app.base, served);
		await readPage(app.base);
		expect(app.graphReads()).toBe(1);
		offset += 14 * 60_000;
		await readPage(app.base);
		expect(app.graphReads()).toBe(1);
		offset += 2 * 60_000;
		await readPage(app.base);
		await pageWhere(app.base, served);
		expect(app.graphReads()).toBe(2);
	} finally {
		await app.stop();
	}
});

test("a refresh reads the graph again, and the page keeps the stored graph when the daemon does not answer", async () => {
	let down = false;
	const app = await serveExpertise({
		...hub,
		"/expertise/graph": () => {
			if (down) {
				throw new TypeError("Unable to connect");
			}
			return graph;
		},
	});
	try {
		await pageWhere(app.base, served);
		down = true;
		const refresh = await fetch(new URL("/api/expertise/refresh", app.base), {
			method: "POST",
		});
		expect(refresh.status).toBe(202);
		const page = await pageWhere(
			app.base,
			(next) => !next.refreshing && next.unreachable,
		);
		expect(app.graphReads()).toBe(2);
		expect(page.factory).toBe("work hub");
		expect(page.people.map((person) => person.name)).toEqual(["Ann", "Bo"]);
	} finally {
		await app.stop();
	}
});
