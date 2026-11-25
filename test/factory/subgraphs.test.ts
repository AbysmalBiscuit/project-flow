import { describe, expect, test } from "bun:test";

import type {
	RunCheckpoint,
	RunGraph,
	RunGraphNode,
} from "../../src/domain.ts";
import hubEvents from "../fixtures/factory-hub-events.json";
import hubRuns from "../fixtures/factory-hub-runs.json";
import { EventFeed, hub } from "../support/factory.ts";
import {
	checkpointOf,
	factoryRunOf,
	overviewWhere,
	serveRuns,
} from "./_support.ts";

const runPath = `/runs/${hubRuns.runs[0]?.id}`;

const entryGraph = {
	name: "Main",
	nodes: [
		{ id: "start", attrs: { shape: "Mdiamond" }, handler: "start" },
		{
			id: "post_pr",
			attrs: { label: "Post PR", prompt_file: "post-pr.dot" },
			handler: "codergen",
		},
		{
			id: "round",
			attrs: { label: "Round", prompt_file: "round.dot" },
			handler: "codergen",
		},
		{ id: "exit", attrs: { shape: "Msquare" }, handler: "exit" },
	],
	edges: [
		{ from: "start", to: "post_pr" },
		{ from: "post_pr", to: "round" },
		{ from: "round", to: "exit" },
	],
};

const source = {
	entry: "main.dot",
	graphs: {
		"main.dot": `digraph Main {
			start [shape=Mdiamond]
			exit [shape=Msquare]
			post_pr [label="Post PR", prompt_file="post-pr.dot"]
			round [label="Round", prompt_file="round.dot"]
			start -> post_pr -> round -> exit
		}`,
		"post-pr.dot": `digraph PostPr {
			start [shape=Mdiamond]
			exit [shape=Msquare]
			open [shape=parallelogram]
			verified [label="Verified", prompt_file="risk.dot"]
			publish [shape=box]
			start -> open -> verified
			verified -> publish [label="low", condition="preferred_label=low"]
			publish -> exit
		}`,
		"risk.dot": `digraph Risk {
			start [shape=Mdiamond]
			exit [shape=Msquare]
			risk [shape=parallelogram]
			classify [shape=box, class="reviewer"]
			start -> risk -> classify -> risk
			risk -> exit
		}`,
		"round.dot": `digraph Round {
			start [shape=Mdiamond]
			exit [shape=Msquare]
			fan [shape=component]
			verify [shape=box]
			review [shape=box]
			slices [type="file_groups"]
			join [shape=tripleoctagon]
			start -> fan
			fan -> verify -> join
			fan -> review -> join
			fan -> slices -> join
			join -> exit
		}`,
	},
};

const inVerified = {
	current_node: "classify",
	stack: [{ node: "post_pr" }, { node: "verified" }],
	completed_nodes: ["start", "start", "open", "start", "risk"],
	visits: { start: 1 },
	status: "running",
};

const inRound = {
	current_node: "fan",
	stack: [{ node: "round" }],
	completed_nodes: [
		"start",
		...["start", "open", "start", "risk", "classify", "risk", "verified"],
		...["publish", "post_pr"],
		...["start", "fan"],
	],
	visits: { start: 1, post_pr: 1 },
	status: "running",
};

const answers = (checkpoint: object) => ({
	...hub,
	[`${runPath}/graph`]: entryGraph,
	[`${runPath}/source`]: source,
	[`${runPath}/checkpoint`]: checkpoint,
});

function stageAt(
	graph: RunGraph | null | undefined,
	path: string,
): RunGraphNode | undefined {
	return graph?.nodes
		.map((node) =>
			node.id === path
				? node
				: path.startsWith(`${node.id}/`)
					? stageAt(node.child, path)
					: undefined,
		)
		.find((node) => node !== undefined);
}

const statesIn = (graph: RunGraph | null | undefined) =>
	Object.fromEntries((graph?.nodes ?? []).map((node) => [node.id, node.state]));

async function graphOf(base: string): Promise<RunCheckpoint["graph"]> {
	const response = await checkpointOf(base);
	expect(response.status).toBe(200);
	return ((await response.json()) as RunCheckpoint).graph;
}

async function servedGraph(checkpoint: object, more: object = {}) {
	const app = await serveRuns({ ...answers(checkpoint), ...more }, [41]);
	try {
		return await graphOf(app.base);
	} finally {
		await app.stop();
	}
}

describe("the child graphs of a run graph", () => {
	test("a stage that calls a child graph holds each stage and edge of that graph from the workflow source", async () => {
		const child = stageAt(await servedGraph(inVerified), "post_pr")?.child;
		expect(
			child?.nodes.map(({ id, shape, kind }) => [id, shape, kind]),
		).toEqual([
			["post_pr/start", "Mdiamond", "start"],
			["post_pr/exit", "Msquare", "exit"],
			["post_pr/open", "parallelogram", "tool"],
			["post_pr/verified", "box", "codergen"],
			["post_pr/publish", "box", "codergen"],
		]);
		expect(child?.edges).toEqual([
			{ from: "post_pr/start", to: "post_pr/open" },
			{ from: "post_pr/open", to: "post_pr/verified" },
			{
				from: "post_pr/verified",
				to: "post_pr/publish",
				label: "low",
				condition: "preferred_label=low",
			},
			{ from: "post_pr/publish", to: "post_pr/exit" },
		]);
	});

	test("a completed stage of a nested call counts in the graph that holds it", async () => {
		const graph = await servedGraph(inVerified);
		expect(statesIn(stageAt(graph, "post_pr")?.child)).toEqual({
			"post_pr/start": "completed",
			"post_pr/exit": "ahead",
			"post_pr/open": "completed",
			"post_pr/verified": "current",
			"post_pr/publish": "ahead",
		});
		expect(statesIn(stageAt(graph, "post_pr/verified")?.child)).toEqual({
			"post_pr/verified/start": "completed",
			"post_pr/verified/exit": "ahead",
			"post_pr/verified/risk": "completed",
			"post_pr/verified/classify": "current",
		});
	});

	test("an open call that has ended no stage takes no stage of an earlier call", async () => {
		const graph = await servedGraph({
			...inRound,
			current_node: "fan",
			completed_nodes: [
				"start",
				...["start", "open", "start", "risk", "classify", "risk"],
				...["verified", "publish"],
			],
			stack: [{ node: "post_pr" }, { node: "verified" }],
		});
		expect(stageAt(graph, "post_pr/start")?.visits).toBe(1);
		expect(stageAt(graph, "post_pr/publish")?.state).toBe("completed");
		expect(stageAt(graph, "post_pr/verified/start")?.visits).toBe(1);
	});

	test("an ended nested call keeps the visits of its stages", async () => {
		const graph = await servedGraph(inRound);
		expect(stageAt(graph, "post_pr/verified/risk")?.visits).toBe(2);
		expect(stageAt(graph, "post_pr/verified/classify")?.visits).toBe(1);
		expect(stageAt(graph, "post_pr/verified")).toMatchObject({
			state: "completed",
			visits: 1,
		});
	});

	test("each branch of a fan-out that has a live agent is current, with the copies of a stage that run", async () => {
		const worker = { current_tool: "Bash", last_message: "", turn: "running" };
		const graph = await servedGraph(inRound, {
			[`${runPath}/workers`]: {
				workers: {
					"round/verify": worker,
					"round/review": { ...worker, turn: "ended" },
					"round/slices_1": worker,
					"round/slices_3": worker,
				},
			},
		});
		expect(statesIn(stageAt(graph, "round")?.child)).toEqual({
			"round/start": "completed",
			"round/exit": "ahead",
			"round/fan": "completed",
			"round/verify": "current",
			"round/review": "ahead",
			"round/slices": "current",
			"round/join": "ahead",
		});
		expect(stageAt(graph, "round/slices")?.copies).toEqual([
			"slices_1",
			"slices_3",
		]);
	});

	test("a branch of a fan-out is current from its start event to its end event", async () => {
		const feed = new EventFeed();
		const app = await serveRuns({ ...answers(inRound), "/events": feed }, [41]);
		const [template] = hubEvents;
		const send = (event: string, path: string) =>
			feed.send({
				...template,
				item: { ...template?.item, event, node_path: path },
			});
		try {
			await feed.connected(1);
			send("stage.started", "round");
			send("stage.started", "round/verify");
			send("stage.started", "round/review");
			send("stage.completed", "round/verify");
			send("stage.started", "round/slices");
			await overviewWhere(
				app.base,
				(seen) => factoryRunOf(seen, 41)?.stage === "round/slices",
			);
			expect(
				statesIn(stageAt(await graphOf(app.base), "round")?.child),
			).toMatchObject({
				"round/verify": "completed",
				"round/review": "current",
				"round/slices": "current",
			});
		} finally {
			await app.stop();
		}
	});
});
