import { useMemo } from "react";

import { board } from "./board-styles.ts";
import type { Picks } from "./expertise-cards.tsx";
import {
	type ExpertiseFilter,
	filterCount,
	keepsRelation,
	keepsTeam,
	reachesMinScore,
	searchMatches,
	upTo,
} from "./expertise-filter.ts";
import {
	ExpertiseGraph,
	type GraphLink,
	type GraphNode,
	LegendSample,
} from "./expertise-graph.tsx";
import type { ExpertisePage, ExpertTopic } from "./expertise-page.ts";
import { styles } from "./expertise-styles.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import {
	Detail,
	graphPicks,
	personGraphNode,
	personNode,
	pickOne,
	share,
	teamTones,
	topicNode,
	withLeftOff,
} from "./expertise-view-common.tsx";
import { clsx } from "./ui.ts";

/** The people that the topic graph draws for each topic. */
const peoplePerTopic = 3;

function TopicsLegend({ withPeople }: { withPeople: boolean }) {
	const { legend } = expertiseCopy;
	return (
		<>
			<ul className={clsx(board.legendRow)}>
				<li className={clsx(board.legendItem)}>
					<LegendSample shape="topic" />
					{legend.topic}
				</li>
				{withPeople ? (
					<li className={clsx(board.legendItem)}>
						<LegendSample shape="person" />
						{legend.person}
					</li>
				) : null}
			</ul>
			<p className={clsx(board.legendNote, board.legendEdge)}>
				<LegendSample shape="topic" />
				<LegendSample shape="topicLarge" />
				{legend.summed}
			</p>
			<p className={clsx(board.legendNote, board.legendEdge)}>
				<LegendSample shape="dashed" />
				{legend.parent}
			</p>
			{withPeople ? (
				<p className={clsx(board.legendNote, board.legendEdge)}>
					<LegendSample shape="line" />
					<LegendSample shape="lineThick" />
					{legend.knows}
				</p>
			) : null}
		</>
	);
}

/** The topics under `root`, `root` included. */
function topicsUnder(
	topics: readonly ExpertTopic[],
	root: string,
): Set<string> {
	const children = Map.groupBy(topics, (topic) => topic.parent);
	const found = new Set<string>();
	const queue = [root];
	for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
		if (found.has(name)) {
			continue;
		}
		found.add(name);
		for (const child of children.get(name) ?? []) {
			queue.push(child.name);
		}
	}
	return found;
}

/** The nearest ancestor of `name` that the graph shows, so a shown topic links to it. */
function shownAncestor(
	name: string,
	parents: ReadonlyMap<string, string | null>,
	shown: ReadonlySet<string>,
): string | null {
	const seen = new Set([name]);
	for (
		let parent = parents.get(name) ?? null;
		parent !== null && !seen.has(parent);
		parent = parents.get(parent) ?? null
	) {
		if (shown.has(parent)) {
			return parent;
		}
		seen.add(parent);
	}
	return null;
}

/** The top-level ancestor of `name`, or `name` itself when it has no parent. */
function topLevelOf(
	name: string,
	parents: ReadonlyMap<string, string | null>,
): string {
	const seen = new Set([name]);
	let top = name;
	for (
		let parent = parents.get(name) ?? null;
		parent !== null && !seen.has(parent);
		parent = parents.get(parent) ?? null
	) {
		seen.add(parent);
		top = parent;
	}
	return top;
}

/** Who knows what: topics under their parents, and each person on the topics they know. */
export function TopicsView({
	page,
	picked,
	onPick,
	filter,
	grouped,
}: {
	page: ExpertisePage;
	picked: Picks;
	onPick: (picked: Picks) => void;
	filter: ExpertiseFilter;
	grouped: boolean;
}) {
	const { nodes, links } = useMemo(() => {
		const { root, withPeople } = filter;
		const hits = searchMatches(page, filter.search);
		const relationLinks = page.topicLinks.filter((link) =>
			keepsRelation(link, filter.relations),
		);
		const matching =
			hits === null
				? null
				: new Set([
						...hits.topics,
						...relationLinks
							.filter((link) => hits.people.has(link.person))
							.map((link) => link.topic),
					]);
		const underRoot = root === null ? null : topicsUnder(page.topics, root);
		const inScope = (name: string) =>
			(underRoot === null || underRoot.has(name)) &&
			(matching === null || matching.has(name));
		const heads = page.topics.filter(
			(topic) =>
				(root === null ? topic.parent === null : topic.name === root) &&
				(matching === null || matching.has(topic.name)),
		);
		const topTopic = Math.max(0, ...page.topics.map((topic) => topic.score));
		const reachesTopic = (topic: ExpertTopic) =>
			reachesMinScore(topic.score, topTopic, filter.minScore);
		const candidates = page.topics.filter(
			(topic) => topic.score > 0 && inScope(topic.name) && reachesTopic(topic),
		);
		const topics = [
			...heads.filter(reachesTopic),
			...upTo(
				candidates
					.filter((topic) => !heads.includes(topic))
					.toSorted((left, right) => right.score - left.score),
				filter.topicCount,
			),
		];
		const shown = new Set(topics.map((topic) => topic.name));
		const parents = new Map(
			page.topics.map((topic) => [topic.name, topic.parent]),
		);
		const topPerson = Math.max(0, ...page.people.map((person) => person.score));
		const personScore = new Map(
			page.people.map((person) => [person.id, person.score]),
		);
		const personById = new Map(
			page.people.map((person) => [person.id, person]),
		);
		const keptTeam = (personId: string) => {
			const person = personById.get(personId);
			return person === undefined || keepsTeam(person, filter.teams);
		};
		const visible = (personId: string) =>
			keptTeam(personId) &&
			(filter.withLeft || withLeftOff(page, personId)) &&
			reachesMinScore(
				personScore.get(personId) ?? 0,
				topPerson,
				filter.minScore,
			);
		const knowing = withPeople
			? [
					...Map.groupBy(
						relationLinks.filter(
							(link) =>
								shown.has(link.topic) && link.score > 0 && visible(link.person),
						),
						(link) => link.topic,
					).values(),
				].flatMap((links) =>
					links
						.toSorted((left, right) => right.score - left.score)
						.slice(0, peoplePerTopic),
				)
			: [];
		const peopleIds = new Set([
			...knowing.map((link) => link.person),
			...(withPeople && hits !== null ? hits.people : []),
		]);
		const people = page.people.filter(
			(person) => peopleIds.has(person.id) && visible(person.id),
		);
		const largestTopic = Math.max(0, ...topics.map((topic) => topic.score));
		const largestPerson = Math.max(0, ...people.map((person) => person.score));
		const strongest = Math.max(0, ...knowing.map((link) => link.score));
		const tones = teamTones(page.people);
		const topicNodes = topics.map((topic): GraphNode => ({
			id: topicNode(topic.name),
			label: topic.name,
			meta: null,
			kind: "topic",
			size: share(topic.score, largestTopic),
			...(grouped ? { groups: [topLevelOf(topic.name, parents)] } : {}),
			tone: null,
		}));
		const parentLinks = topics.flatMap((topic): GraphLink[] => {
			const ancestor = shownAncestor(topic.name, parents, shown);
			return ancestor === null
				? []
				: [
						{
							id: `parent-${topic.name}`,
							source: topicNode(ancestor),
							target: topicNode(topic.name),
							weight: 0.6,
							dashed: true,
						},
					];
		});
		const knowLinks = knowing.map((link): GraphLink => ({
			id: `knows-${link.person}-${link.topic}`,
			source: personNode(link.person),
			target: topicNode(link.topic),
			weight: share(link.score, strongest),
			dashed: false,
		}));
		return {
			nodes: [
				...topicNodes,
				...people.map((person) =>
					personGraphNode(person, largestPerson, tones, grouped),
				),
			],
			links: [...parentLinks, ...knowLinks],
		};
	}, [page, filter, grouped]);
	const last = picked.at(-1);
	if (nodes.length === 0) {
		return (
			<p className={clsx(styles.note)}>
				{filter.search.trim() === "" && filterCount(filter) === 0
					? expertiseCopy.noTopics
					: expertiseCopy.noMatch}
			</p>
		);
	}
	return (
		<div className={clsx(styles.split, last === undefined && styles.splitSolo)}>
			<ExpertiseGraph
				id="expertise-topics"
				nodes={nodes}
				links={links}
				{...graphPicks(picked, onPick)}
				label={expertiseCopy.views.topics}
				legend={<TopicsLegend withPeople={filter.withPeople} />}
			/>
			{last === undefined ? null : (
				<Detail page={page} picked={last} onPick={pickOne(onPick)} />
			)}
		</div>
	);
}
