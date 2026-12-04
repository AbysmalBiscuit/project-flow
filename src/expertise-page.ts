import { z } from "zod";

const nullable = z.string().nullable().default(null);

/** One person of the expertise graph, as `GET /expertise/graph` gives it. */
const storedPerson = z.object({
	id: z.string(),
	name: z.string(),
	role: nullable,
	team: nullable,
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

/** What Lev decides on a batch in review, as the daemon names the route. */
export const batchVerdict = z.enum(["release", "discard"]);

/** What Lev decides on a merge proposal. */
export const mergeDecision = z.enum(["confirm", "reject"]);

/** The body of `POST /api/expertise/merges/:id`. */
export const mergeDecisionBody = z.object({ decision: mergeDecision });

export type BatchVerdict = z.infer<typeof batchVerdict>;
export type MergeDecision = z.infer<typeof mergeDecision>;

export type ExpertPerson = {
	id: string;
	name: string;
	role: string | null;
	team: string | null;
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

/** One link of evidence of an assertion. */
export type ExpertEvidence = {
	link: string;
	kind: string;
	relation: string;
	author: string;
	pinned: boolean;
	at: string;
	score: number;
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
	/** The evidence, newest first. */
	evidence: ExpertEvidence[];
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

/** `GET /api/expertise`: the expertise graph of the factory that serves it. */
export type ExpertisePage = {
	/** The factory that answered, or null when none did. */
	factory: string | null;
	/** True when every reachable factory answered the read with 404. */
	notServed: boolean;
	/** The reason of the factory that refused the read. */
	refused: string | null;
	people: ExpertPerson[];
	topics: ExpertTopic[];
	personLinks: PersonLink[];
	topicLinks: TopicLink[];
	batches: ReviewBatch[];
	merges: MergeProposal[];
};

/** A batch verdict or a merge decision: the reason of a refusal, "not served", null when no factory answered, or "done". */
export type ExpertiseWriteResult =
	"done" | "not served" | { refused: string } | null;

/** The page of a factory that gave no graph. */
export function emptyExpertise(
	factory: string | null,
	notServed: boolean,
	refused: string | null,
): ExpertisePage {
	return {
		factory,
		notServed,
		refused,
		people: [],
		topics: [],
		personLinks: [],
		topicLinks: [],
		batches: [],
		merges: [],
	};
}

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
			evidence: [],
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
		link.evidence.push({
			link: row.evidence_link,
			kind: row.evidence_kind,
			relation: row.relation,
			author: row.author,
			pinned: row.pinned,
			at: row.evidence_at,
			score: row.score,
		});
		links.set(key, link);
	}
	return [...links.values()]
		.map((link) => ({
			...link,
			score: link.notInvolved ? 0 : link.score,
			evidence: link.evidence.toSorted((left, right) =>
				right.at.localeCompare(left.at),
			),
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

/** The Expertise tab of the graph that `factory` served. */
export function expertisePage(
	graph: ExpertiseGraph,
	factory: string,
): ExpertisePage {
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
		factory,
		notServed: false,
		refused: null,
		people: graph.people.map((person) => ({
			id: person.id,
			name: person.name,
			role: person.role,
			team: person.team,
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
