import { describe, expect, test } from "bun:test";

import type { Configuration } from "../../src/configuration.ts";
import { withApp, withAppFile } from "./_support.ts";

describe("settings tab views", () => {
	test("the Factories tab ranges and page sizes save without a tracker poll and survive a restart", async () => {
		const factoriesView = {
			outcomeDays: 30,
			stageDays: 7,
			pageSize: { running: 5, attention: 20, queue: 50 },
		} as const;
		await withApp(
			JSON.stringify({ pinned: [] }),
			async (base, path, requests) => {
				const before = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(before.factoriesView).toEqual({
					outcomeDays: 14,
					stageDays: 30,
					pageSize: { running: 10, attention: 10, queue: 10 },
				});
				const seen = requests.length;
				const saved = await fetch(new URL("/api/settings", base), {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ ...before, factoriesView }),
				});
				expect(saved.status).toBe(200);
				expect(((await saved.json()) as Configuration).factoriesView).toEqual(
					factoriesView,
				);
				expect(requests.length).toBe(seen);
				await withAppFile(path, async (restarted) => {
					const again = (await (
						await fetch(new URL("/api/settings", restarted))
					).json()) as Configuration;
					expect(again.factoriesView).toEqual(factoriesView);
				});
			},
		);
	});

	test("a Factories tab range the tab does not offer names the field and leaves the file", async () => {
		await withApp(JSON.stringify({ pinned: [] }), async (base) => {
			const before = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			const refused = await fetch(new URL("/api/settings", base), {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					...before,
					factoriesView: { ...before.factoriesView, outcomeDays: 3 },
				}),
			});
			expect(refused.status).toBe(400);
			expect(await refused.text()).toContain("factoriesView");
			const after = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			expect(after.factoriesView.outcomeDays).toBe(14);
		});
	});

	test("the Memories tab saves its last state tab without a tracker poll and survives a restart", async () => {
		const memoriesView = { tab: "conflicting" } as const;
		await withApp(
			JSON.stringify({ pinned: [] }),
			async (base, path, requests) => {
				const before = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(before.memoriesView).toEqual({ tab: "all" });
				const seen = requests.length;
				const saved = await fetch(new URL("/api/settings", base), {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ ...before, memoriesView }),
				});
				expect(saved.status).toBe(200);
				expect(((await saved.json()) as Configuration).memoriesView).toEqual(
					memoriesView,
				);
				expect(requests.length).toBe(seen);
				await withAppFile(path, async (restarted) => {
					const again = (await (
						await fetch(new URL("/api/settings", restarted))
					).json()) as Configuration;
					expect(again.memoriesView).toEqual(memoriesView);
				});
			},
		);
	});

	test("a Memories tab the page does not offer names the field and leaves the file", async () => {
		await withApp(JSON.stringify({ pinned: [] }), async (base) => {
			const before = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			const refused = await fetch(new URL("/api/settings", base), {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					...before,
					memoriesView: { tab: "archived" },
				}),
			});
			expect(refused.status).toBe(400);
			expect(await refused.text()).toContain("memoriesView");
			const after = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			expect(after.memoriesView).toEqual({ tab: "all" });
		});
	});

	test("the Expertise tab saves its view, filters, group and search without a tracker poll and survives a restart", async () => {
		const expertiseView = {
			view: "topics",
			groupBy: "team",
			filter: {
				search: "infra",
				root: "eng",
				relations: ["owns"],
				teams: ["lab"],
				withPeople: false,
				withLeft: true,
				topicCount: 10,
				linksPerPerson: 0,
				minScore: 25,
			},
		} satisfies Configuration["expertiseView"];
		await withApp(
			JSON.stringify({ pinned: [] }),
			async (base, path, requests) => {
				const before = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(before.expertiseView).toEqual({
					view: "people",
					groupBy: "none",
					filter: {
						search: "",
						root: null,
						relations: [],
						teams: [],
						withPeople: true,
						withLeft: false,
						topicCount: 40,
						linksPerPerson: 4,
						minScore: 0,
					},
				});
				const seen = requests.length;
				const saved = await fetch(new URL("/api/settings", base), {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ ...before, expertiseView }),
				});
				expect(saved.status).toBe(200);
				expect(((await saved.json()) as Configuration).expertiseView).toEqual(
					expertiseView,
				);
				expect(requests.length).toBe(seen);
				await withAppFile(path, async (restarted) => {
					const again = (await (
						await fetch(new URL("/api/settings", restarted))
					).json()) as Configuration;
					expect(again.expertiseView).toEqual(expertiseView);
				});
			},
		);
	});

	test("a negative Expertise max from an older file loads as 0, the count that shows every item", async () => {
		await withApp(
			JSON.stringify({
				pinned: [],
				expertiseView: { filter: { topicCount: -1, linksPerPerson: -1 } },
			}),
			async (base) => {
				const settings = (await (
					await fetch(new URL("/api/settings", base))
				).json()) as Configuration;
				expect(settings.expertiseView.filter.topicCount).toBe(0);
				expect(settings.expertiseView.filter.linksPerPerson).toBe(0);
			},
		);
	});

	test("the Expertise group by topic saves and survives a restart", async () => {
		await withApp(JSON.stringify({ pinned: [] }), async (base, path) => {
			const before = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			const saved = await fetch(new URL("/api/settings", base), {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					...before,
					expertiseView: { ...before.expertiseView, groupBy: "topic" },
				}),
			});
			expect(saved.status).toBe(200);
			await withAppFile(path, async (restarted) => {
				const again = (await (
					await fetch(new URL("/api/settings", restarted))
				).json()) as Configuration;
				expect(again.expertiseView.groupBy).toBe("topic");
			});
		});
	});

	test("an Expertise group the tab does not offer names the field and leaves the file", async () => {
		await withApp(JSON.stringify({ pinned: [] }), async (base) => {
			const before = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			const refused = await fetch(new URL("/api/settings", base), {
				method: "PUT",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					...before,
					expertiseView: { ...before.expertiseView, groupBy: "role" },
				}),
			});
			expect(refused.status).toBe(400);
			expect(await refused.text()).toContain("expertiseView");
			const after = (await (
				await fetch(new URL("/api/settings", base))
			).json()) as Configuration;
			expect(after.expertiseView.groupBy).toBe("none");
		});
	});
});
