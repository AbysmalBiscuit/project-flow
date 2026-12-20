import { z } from "zod";

const nullable = z.string().nullable().default(null);

/** One person of the expertise graph, as `GET /expertise/graph` gives it. */
const storedPerson = z.object({
	id: z.string(),
	name: z.string(),
	role: nullable,
	teams: z.array(z.string()).default([]),
	slack_id: nullable,
	left_at: nullable,
});

const storedTopic = z.object({
	name: z.string(),
	parent: nullable,
	description: nullable,
});

/** One assertion that is not withdrawn, with the score that it adds now. */
const scoredAssertion = z.object({
	id: z.string(),
	person: z.string(),
	relation: z.string(),
	topic: z.string(),
	evidence_link: z.string(),
	evidence_at: z.string(),
	evidence_kind: z.string(),
	author: z.string(),
	pinned: z.boolean(),
	state: z.enum(["review", "live"]),
	created_at: z.string(),
	batch: nullable,
	parent: nullable,
	thread: nullable,
	score: z.number(),
});

/** One interaction of two people, with its weight after its decay. */
const scoredInteraction = z.object({
	first_id: z.string(),
	second_id: z.string(),
	kind: z.string(),
	evidence_link: z.string(),
	happened_at: z.string(),
	thread: nullable,
	score: z.number(),
});

const topicMerge = z.object({
	id: z.string(),
	merged: z.string(),
	kept: z.string(),
	similarity: z.number(),
	state: z.string(),
	proposed_at: z.string(),
});

/** `GET /expertise/graph` of a daemon: the whole expertise graph, and the merge proposals that wait for a person. */
export const expertiseGraph = z.object({
	people: z.array(storedPerson),
	topics: z.array(storedTopic),
	assertions: z.array(scoredAssertion),
	interactions: z.array(scoredInteraction),
	merges: z.array(topicMerge),
});

export type ExpertiseGraph = z.infer<typeof expertiseGraph>;

/** A graph as the daemon sends it, before the defaults of the schema apply. */
export type ExpertiseGraphReply = z.input<typeof expertiseGraph>;

/** What Lev decides on a batch in review. */
export const batchVerdict = z.enum(["release", "discard"]);

/** The body of `POST /api/expertise/batches` and of the daemon `POST /expertise/batches`: each batch in review with its verdict. */
export const batchVerdicts = z.strictObject({
	verdicts: z
		.array(z.strictObject({ batch: z.string().min(1), verdict: batchVerdict }))
		.min(1),
});

export type BatchVerdicts = z.infer<typeof batchVerdicts>;

/** The move of one batch: how many assertions moved, to which state, and each topic that the topic check of a release refused. */
const batchMove = z.object({
	batch: z.string(),
	count: z.number(),
	state: z.string(),
	refused: z
		.array(
			z.object({ topic: z.string(), reason: z.string(), parent: nullable }),
		)
		.default([]),
});

export type BatchMove = z.infer<typeof batchMove>;

/** The answer of the daemon `POST /expertise/batches`: the move of each batch, in the order of the call. */
export const batchesMoved = z.object({ batches: z.array(batchMove) });

/** What Lev decides on a merge proposal. */
export const mergeDecision = z.enum(["confirm", "reject"]);

const mergeId = z.string().min(1);

/** The body of `POST /api/expertise/merges`: each merge proposal with its decision. A confirm with `kept` keeps that topic of the proposal, and one without it keeps the topic that the proposal keeps. */
export const mergeDecisions = z.strictObject({
	decisions: z
		.array(
			z.discriminatedUnion("decision", [
				z.strictObject({
					id: mergeId,
					decision: z.literal("confirm"),
					kept: z.string().min(1).optional(),
				}),
				z.strictObject({ id: mergeId, decision: z.literal("reject") }),
			]),
		)
		.min(1),
});

export type MergeDecisions = z.infer<typeof mergeDecisions>["decisions"];

/** The answer of `POST /api/expertise/merges`: for each proposal, in the order of the call, why it has no decision, or null when the factory took the decision. */
export const mergesDecided = z.object({
	merges: z.array(z.object({ id: z.string(), error: z.string().nullable() })),
});

export type BatchVerdict = z.infer<typeof batchVerdict>;
export type MergeDecision = z.infer<typeof mergeDecision>;
export type MergeVerdict = {
	decision: MergeDecision;
	kept?: string | undefined;
};

export type ExpertPerson = {
	id: string;
	name: string;
	role: string | null;
	/** Every team of the person, in the order the directory gives them. */
	teams: string[];
	slackId: string | null;
	/** True when the person left the company. */
	left: boolean;
	/** The sum of the scores of the live assertions of the person. */
	score: number;
};

export type ExpertTopic = {
	name: string;
	parent: string | null;
	description: string | null;
	/** The sum of the scores of the live assertions on the topic. */
	score: number;
};

/** One live assertion with its evidence, as the person and topic cards list it for grading. */
export type ExpertAssertion = {
	id: string;
	person: string;
	personName: string;
	topic: string;
	relation: string;
	score: number;
	pinned: boolean;
	link: string;
	kind: string;
	author: string;
	at: string;
};

/** The live assertions of one person on one topic, as one link. */
export type TopicLink = {
	person: string;
	topic: string;
	score: number;
	pinned: boolean;
	/** True when a pinned `not_involved` assertion removes the person from the topic. */
	notInvolved: boolean;
	relations: string[];
	/** The number of live assertions of the link. */
	count: number;
};

/** The interactions of two people, as one link. */
export type PersonLink = {
	first: string;
	second: string;
	score: number;
	interactions: number;
	/** The Slack threads that the two people shared. */
	threads: number;
};

/** One assertion of a batch in review. */
export type ReviewAssertion = {
	id: string;
	person: string;
	personName: string;
	relation: string;
	topic: string;
	parent: string | null;
	link: string;
	kind: string;
	author: string;
	at: string;
};

/** A batch of assertions that waits for Lev to release or discard it. */
export type ReviewBatch = {
	batch: string;
	createdAt: string;
	assertions: ReviewAssertion[];
};

/** A proposal to fold one near-duplicate topic into another. */
export type MergeProposal = {
	id: string;
	merged: string;
	kept: string;
	similarity: number;
	proposedAt: string;
	/** The live assertions on each topic of the proposal. */
	mergedCount: number;
	keptCount: number;
};

/** What the tab draws of one graph. */
export type ExpertiseContent = {
	people: ExpertPerson[];
	topics: ExpertTopic[];
	personLinks: PersonLink[];
	topicLinks: TopicLink[];
	batches: ReviewBatch[];
	merges: MergeProposal[];
};

/** `GET /api/expertise`: the stored expertise graph, and how the last read of it went. */
export type ExpertisePage = ExpertiseContent & {
	/** The factory that served the stored graph, or null when no graph is stored. */
	factory: string | null;
	/** When the factory served the stored graph. */
	fetchedAt: string | null;
	/** True while a read of the graph runs. */
	refreshing: boolean;
	/** True when every reachable factory answered the last read with 404. */
	notServed: boolean;
	/** The reason of the factory that refused the last read. */
	refused: string | null;
	/** The factory that refused the last read. */
	refusedBy: string | null;
	/** True when no factory answered the last read. */
	unreachable: boolean;
	/** The Slack member ID that corrections go out as, or null when the settings have none. */
	author: string | null;
};

/** A write to the factory: the reason of a refusal, "not served", "timed out" when the factory may still apply the write, null when no factory answered, or the answer. */
export type ExpertiseWriteResult<T> =
	{ done: T } | "not served" | "timed out" | { refused: string } | null;

/** The relations that an assertion names, as the daemon spells them. */
export const assertionRelation = z.enum([
	"works_on",
	"owns",
	"decided",
	"answered",
	"asked_about",
	"not_involved",
]);

/** The body of `POST /api/expertise/corrections`: pin how a person relates to a topic. */
export const correctionBody = z.object({
	person: z.string().min(1),
	relation: assertionRelation,
	topic: z.string().trim().min(1),
});

export type CorrectionBody = z.infer<typeof correctionBody>;

/** The answer of `POST /expertise/corrections` of a daemon. */
export const corrected = z.object({ id: z.string() });

/** The evidence link of a correction that Lev sends from the tab. */
export const correctionEvidence = "project-flow";

/** The content of a factory that gave no graph. */
export const emptyContent: ExpertiseContent = {
	people: [],
	topics: [],
	personLinks: [],
	topicLinks: [],
	batches: [],
	merges: [],
};

const pairKey = (first: string, second: string) =>
	JSON.stringify([first, second].sort());

const add = (totals: Map<string, number>, key: string, score: number) =>
	totals.set(key, (totals.get(key) ?? 0) + score);

/** The links between people: the interactions of each pair, summed. */
function personLinks(graph: ExpertiseGraph): PersonLink[] {
	const pairs = new Map<string, { link: PersonLink; threads: Set<string> }>();
	for (const row of graph.interactions) {
		const key = pairKey(row.first_id, row.second_id);
		const found = pairs.get(key) ?? {
			link: {
				first: row.first_id,
				second: row.second_id,
				score: 0,
				interactions: 0,
				threads: 0,
			},
			threads: new Set<string>(),
		};
		found.link.score += row.score;
		found.link.interactions += 1;
		if (row.thread !== null) {
			found.threads.add(row.thread);
		}
		pairs.set(key, found);
	}
	return [...pairs.values()]
		.map(({ link, threads }) => ({ ...link, threads: threads.size }))
		.sort((left, right) => right.score - left.score);
}

/** The links of people to topics: the live assertions of each person on each topic, summed. */
function topicLinks(live: ExpertiseGraph["assertions"]): TopicLink[] {
	const links = new Map<string, TopicLink>();
	for (const row of live) {
		const key = JSON.stringify([row.person, row.topic]);
		const link = links.get(key) ?? {
			person: row.person,
			topic: row.topic,
			score: 0,
			pinned: false,
			notInvolved: false,
			relations: [],
			count: 0,
		};
		const notInvolved = row.relation === "not_involved" && row.pinned;
		link.notInvolved ||= notInvolved;
		if (row.relation !== "not_involved") {
			link.score += row.score;
		}
		link.pinned ||= row.pinned;
		if (!link.relations.includes(row.relation)) {
			link.relations.push(row.relation);
		}
		link.count += 1;
		links.set(key, link);
	}
	return [...links.values()]
		.map((link) => ({
			...link,
			score: link.notInvolved ? 0 : link.score,
		}))
		.sort((left, right) => right.score - left.score);
}

/** The batches in review, earliest first, each with its assertions by topic and person. */
function reviewBatches(
	review: ExpertiseGraph["assertions"],
	nameOf: (person: string) => string,
): ReviewBatch[] {
	const batches = new Map<string, ReviewBatch>();
	for (const row of review) {
		if (row.batch === null) {
			continue;
		}
		const batch = batches.get(row.batch) ?? {
			batch: row.batch,
			createdAt: row.created_at,
			assertions: [],
		};
		if (row.created_at < batch.createdAt) {
			batch.createdAt = row.created_at;
		}
		batch.assertions.push({
			id: row.id,
			person: row.person,
			personName: nameOf(row.person),
			relation: row.relation,
			topic: row.topic,
			parent: row.parent,
			link: row.evidence_link,
			kind: row.evidence_kind,
			author: row.author,
			at: row.evidence_at,
		});
		batches.set(row.batch, batch);
	}
	return [...batches.values()]
		.map((batch) => ({
			...batch,
			assertions: batch.assertions.toSorted(
				(left, right) =>
					left.topic.localeCompare(right.topic) ||
					left.personName.localeCompare(right.personName),
			),
		}))
		.sort(
			(left, right) =>
				left.createdAt.localeCompare(right.createdAt) ||
				left.batch.localeCompare(right.batch),
		);
}

/** What the Expertise tab draws of a graph. */
export function expertiseContent(graph: ExpertiseGraph): ExpertiseContent {
	const live = graph.assertions.filter((row) => row.state === "live");
	const review = graph.assertions.filter((row) => row.state === "review");
	const byTopic = topicLinks(live);
	const personScores = new Map<string, number>();
	const topicScores = new Map<string, number>();
	const topicCounts = new Map<string, number>();
	for (const link of byTopic) {
		add(personScores, link.person, link.score);
		add(topicScores, link.topic, link.score);
	}
	for (const row of live) {
		add(topicCounts, row.topic, 1);
	}
	const names = new Map(graph.people.map((person) => [person.id, person.name]));
	return {
		people: graph.people.map((person) => ({
			id: person.id,
			name: person.name,
			role: person.role,
			teams: person.teams,
			slackId: person.slack_id,
			left: person.left_at !== null,
			score: personScores.get(person.id) ?? 0,
		})),
		topics: graph.topics.map((topic) => ({
			name: topic.name,
			parent: topic.parent,
			description: topic.description,
			score: topicScores.get(topic.name) ?? 0,
		})),
		personLinks: personLinks(graph),
		topicLinks: byTopic,
		batches: reviewBatches(review, (person) => names.get(person) ?? person),
		merges: graph.merges.map((merge) => ({
			id: merge.id,
			merged: merge.merged,
			kept: merge.kept,
			similarity: merge.similarity,
			proposedAt: merge.proposed_at,
			mergedCount: topicCounts.get(merge.merged) ?? 0,
			keptCount: topicCounts.get(merge.kept) ?? 0,
		})),
	};
}

/** The live assertions of a person or of a topic, best score first. */
export function assertionsOf(
	graph: ExpertiseGraph,
	of: { person: string } | { topic: string },
): ExpertAssertion[] {
	const names = new Map(graph.people.map((person) => [person.id, person.name]));
	return graph.assertions
		.filter(
			(row) =>
				row.state === "live" &&
				("person" in of ? row.person === of.person : row.topic === of.topic),
		)
		.map((row) => ({
			id: row.id,
			person: row.person,
			personName: names.get(row.person) ?? row.person,
			topic: row.topic,
			relation: row.relation,
			score: row.score,
			pinned: row.pinned,
			link: row.evidence_link,
			kind: row.evidence_kind,
			author: row.author,
			at: row.evidence_at,
		}))
		.sort(
			(left, right) =>
				right.score - left.score || left.id.localeCompare(right.id),
		);
}

/** The graph after the daemon withdrew the assertion `id`. */
export function withdrawn(graph: ExpertiseGraph, id: string): ExpertiseGraph {
	return {
		...graph,
		assertions: graph.assertions.filter((row) => row.id !== id),
	};
}

/** The graph after the daemon pinned the correction `id` that `author` wrote. A pin scores 1. */
export function withCorrection(
	graph: ExpertiseGraph,
	correction: CorrectionBody & { id: string; author: string; at: string },
): ExpertiseGraph {
	const pinned: ExpertiseGraph["assertions"][number] = {
		id: correction.id,
		person: correction.person,
		relation: correction.relation,
		topic: correction.topic,
		evidence_link: correctionEvidence,
		evidence_at: correction.at,
		evidence_kind: "human",
		author: correction.author,
		pinned: true,
		state: "live",
		created_at: correction.at,
		batch: null,
		parent: null,
		thread: null,
		score: 1,
	};
	return {
		...graph,
		assertions: [
			...graph.assertions.filter((row) => row.id !== correction.id),
			pinned,
		],
	};
}

/** The graph after the daemon moved the batches. A released assertion goes live, unless the topic check refused its topic. */
export function batchesMovedIn(
	graph: ExpertiseGraph,
	moves: readonly BatchMove[],
): ExpertiseGraph {
	const byBatch = new Map(moves.map((move) => [move.batch, move]));
	return {
		...graph,
		assertions: graph.assertions.flatMap((row) => {
			const move = row.batch === null ? undefined : byBatch.get(row.batch);
			if (move === undefined || row.state !== "review") {
				return [row];
			}
			const live =
				move.state === "live" &&
				!move.refused.some((refusal) => refusal.topic === row.topic);
			return live ? [{ ...row, state: "live" as const }] : [];
		}),
	};
}

/** The graph after Lev decided the merge proposal. */
export function mergeDecided(
	graph: ExpertiseGraph,
	id: string,
): ExpertiseGraph {
	return { ...graph, merges: graph.merges.filter((merge) => merge.id !== id) };
}
