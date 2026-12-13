import { describe, expect, test } from "bun:test";

import type { Configuration } from "../../src/configuration.ts";
import { tempConfig } from "../support/app.ts";
import { withApp, withAppFile } from "./_support.ts";

describe("settings overview view", () => {
	test("overview filter, sort and view mode survive a restart", async () => {
		const { path, cleanup } = await tempConfig(JSON.stringify({ pinned: [] }));
		const overview = {
			filter: "needs-you",
			sort: "blockedBy",
			direction: "desc",
			view: "table",
			showNeedsYou: true,
		} as const;
		try {
			await withAppFile(path, async (base) => {
				const before = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(before.overview).toEqual({
					filter: "all",
					sort: "project",
					direction: "asc",
					view: "cards",
					showNeedsYou: true,
				});
				const saved = await fetch(new URL("/api/settings", base), {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ ...before, overview }),
				});
				expect(saved.status).toBe(200);
				const written = (await saved.json()) as Configuration;
				expect(written.overview).toEqual(overview);
			});
			await withAppFile(path, async (base) => {
				const restarted = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(restarted.overview).toEqual(overview);
			});
		} finally {
			await cleanup();
		}
	});

	test("a saved table column and direction survive a restart", async () => {
		const { path, cleanup } = await tempConfig(
			JSON.stringify({
				pinned: [],
				overview: { filter: "all", sort: "name", view: "cards" },
			}),
		);
		const overview = {
			filter: "all",
			sort: "needsYou",
			direction: "desc",
			view: "table",
			showNeedsYou: true,
		} as const;
		try {
			await withAppFile(path, async (base) => {
				const loaded = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(loaded.overview).toEqual({
					filter: "all",
					sort: "project",
					direction: "asc",
					view: "cards",
					showNeedsYou: true,
				});
				const saved = await fetch(new URL("/api/settings", base), {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ ...loaded, overview }),
				});
				expect(saved.status).toBe(200);
				expect(((await saved.json()) as Configuration).overview).toEqual(
					overview,
				);
				const blank = await fetch(new URL("/api/settings", base), {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						...loaded,
						overview: { ...overview, direction: "   " },
					}),
				});
				expect(blank.status).toBe(400);
				const kept = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(kept.overview).toEqual(overview);
			});
			await withAppFile(path, async (base) => {
				const restarted = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(restarted.overview).toEqual(overview);
			});
		} finally {
			await cleanup();
		}
	});

	test("a blank overview filter names the field and leaves the file", async () => {
		await withApp(JSON.stringify({ pinned: [] }), async (base) => {
			const before = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			const blank = await fetch(new URL("/api/settings", base), {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					...before,
					overview: { filter: "   " as const, sort: "name", view: "cards" },
				}),
			});
			expect(blank.status).toBe(400);
			const body = (await blank.json()) as { error: string };
			expect(body.error).toContain("overview.filter");
			const repeated = await fetch(new URL("/api/settings", base), {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					...before,
					overview: { filter: "sepia" as const, sort: "name", view: "cards" },
				}),
			});
			expect(repeated.status).toBe(400);
			const after = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			expect(after).toEqual(before);
		});
	});

	test("an overview view save skips the tracker poll and any other save polls", async () => {
		await withApp(
			JSON.stringify({ pinned: [] }),
			async (base, _path, requests) => {
				const before = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				const seen = requests.length;
				const viewOnly = await fetch(new URL("/api/settings", base), {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						...before,
						overview: {
							filter: "needs-you",
							sort: "progress",
							direction: "asc",
							view: "table",
						},
					}),
				});
				expect(viewOnly.status).toBe(200);
				const saved = (await viewOnly.json()) as Configuration;
				expect(saved.overview).toEqual({
					filter: "needs-you",
					sort: "progress",
					direction: "asc",
					view: "table",
					showNeedsYou: true,
				});
				expect(requests.length).toBe(seen);

				const other = await fetch(new URL("/api/settings", base), {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						...saved,
						pollIntervalSeconds: 120,
					}),
				});
				expect(other.status).toBe(200);
				expect(requests.length).toBeGreaterThan(seen);
				const after = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(after.pollIntervalSeconds).toBe(120);
				expect(after.overview.view).toBe("table");
			},
		);
	});
});
