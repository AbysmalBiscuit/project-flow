import { describe, expect, test } from "bun:test";

import type { Configuration } from "../../src/configuration.ts";
import { tempConfig } from "../support/app.ts";
import { withApp, withAppFile } from "./_support.ts";

describe("settings project views", () => {
	test("a project graph direction and layout survive a restart", async () => {
		const { path, cleanup } = await tempConfig(JSON.stringify({ pinned: [] }));
		try {
			await withAppFile(path, async (base) => {
				const before = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(before.projectViews).toEqual({});
				const saved = await fetch(new URL("/api/settings", base), {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						...before,
						projectViews: {
							"acme/widget": {
								graphDirection: "top-to-bottom",
								graphLayout: "force",
							},
						},
					}),
				});
				expect(saved.status).toBe(200);
				const written = (await saved.json()) as Configuration;
				expect(written.projectViews["acme/widget"]).toMatchObject({
					graphDirection: "top-to-bottom",
					graphLayout: "force",
				});
			});
			await withAppFile(path, async (base) => {
				const restarted = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(restarted.projectViews["acme/widget"]).toMatchObject({
					graphDirection: "top-to-bottom",
					graphLayout: "force",
				});
			});
		} finally {
			await cleanup();
		}
	});

	test("an unknown project graph direction names the field and leaves the file", async () => {
		await withApp(JSON.stringify({ pinned: [] }), async (base) => {
			const before = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			const rejected = await fetch(new URL("/api/settings", base), {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					...before,
					projectViews: {
						"acme/widget": { graphDirection: "sideways" },
					},
				}),
			});
			expect(rejected.status).toBe(400);
			const body = (await rejected.json()) as { error: string };
			expect(body.error).toContain("projectViews");
			const after = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			expect(after).toEqual(before);
		});
	});

	test("the board open view round-trips", async () => {
		await withApp(JSON.stringify({ pinned: [] }), async (base) => {
			const before = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;

			const saved = await fetch(new URL("/api/settings", base), {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					...before,
					projectViews: {
						"*": {
							openView: "board",
							graphDirection: "left-to-right",
							shownLanes: ["In progress"],
							maxAgeDays: {},
							needsYouOnly: false,
							blockedOnly: false,
							assignees: [],
							search: "",
						},
					},
				}),
			});
			expect(saved.status).toBe(200);
			const body = (await saved.json()) as Configuration;
			expect(body.projectViews["*"]?.openView).toBe("board");

			const again = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			expect(again.projectViews["*"]?.openView).toBe("board");
		});
	});
});
