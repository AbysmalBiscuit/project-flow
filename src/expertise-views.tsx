import * as stylex from "@stylexjs/stylex";
import { useMemo } from "react";

import { board } from "./board-styles.ts";
import {
	PersonCard,
	type Picked,
	type Picks,
	TopicCard,
} from "./expertise-cards.tsx";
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
import type {
	ExpertisePage,
	ExpertPerson,
	ExpertTopic,
	PersonLink,
} from "./expertise-page.ts";
import { styles } from "./expertise-styles.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { clsx } from "./ui.ts";

export type { Picked, Picks };

/** True for a person who is still at the company. */
function withLeftOff(page: ExpertisePage, personId: string): boolean {
	return page.people.find((person) => person.id === personId)?.left !== true;
}

/** The people that the topic graph draws for each topic. */
const peoplePerTopic = 3;

const personNode = (id: string) => `person:${id}`;
const topicNode = (name: string) => `topic:${name}`;

function pickOf(node: string): NonNullable<Picked> {
	const [kind, ...rest] = node.split(":");
	const id = rest.join(":");
	return kind === "topic" ? { kind, id } : { kind: "person", id };
}

const nodeOf = (pick: NonNullable<Picked>) =>
	pick.kind === "person" ? personNode(pick.id) : topicNode(pick.id);

/** The props that tie a graph to the picks of the page. */
function graphPicks(picked: Picks, onPick: (picked: Picks) => void) {
	return {
		picked: picked.map(nodeOf),
		onPick: (nodes: readonly string[]) => onPick(nodes.map(pickOf)),
	};
}

/** A card link picks only the node it names. */
const pickOne =
	(onPick: (picked: Picks) => void) =>
	(pick: Picked): void =>
		onPick(pick === null ? [] : [pick]);

const share = (value: number, largest: number) =>
	largest <= 0 ? 0 : Math.min(1, value / largest);

/** The index of each team, in name order, so a team keeps its colour between the views. */
function teamTones(people: readonly ExpertPerson[]): Map<string, number> {
	const teams = [...new Set(people.flatMap((person) => person.teams))].sort();
	return new Map(teams.map((team, index) => [team, index]));
}

function personGraphNode(
	person: ExpertPerson,
	largest: number,
	tones: Map<string, number>,
	grouped: boolean,
): GraphNode {
	return {
		id: personNode(person.id),
		label: person.name,
		meta: person.teams.length === 0 ? null : person.teams.join(", "),
		kind: "person",
		size: share(person.score, largest),
		tone:
			person.teams[0] === undefined
				? null
				: (tones.get(person.teams[0]) ?? null),
		...(grouped ? { groups: person.teams } : {}),
	};
}

function Detail({
	page,
	picked,
	empty,
	onPick,
}: {
	page: ExpertisePage;
	picked: Picked;
	empty: string;
	onPick: (picked: Picked) => void;
}) {
	const topic =
		picked?.kind === "topic"
			? page.topics.find((item) => item.name === picked.id)
			: undefined;
	return (
		<div className={clsx(styles.detail)}>
			{picked === null ? (
				<p className={clsx(styles.note)}>{empty}</p>
			) : picked.kind === "person" ? (
				<PersonCard page={page} personId={picked.id} onPick={onPick} />
			) : topic === undefined ? null : (
				<TopicCard page={page} topic={topic} onPick={onPick} />
			)}
		</div>
	);
}

/** The strongest `perPerson` links of each person, among the links of shown people. */
function strongestLinks(
	links: readonly PersonLink[],
	shown: ReadonlySet<string>,
	perPerson: number,
): PersonLink[] {
	const kept = new Set<PersonLink>();
	const counts = new Map<string, number>();
	const ranked = links
		.filter((link) => shown.has(link.first) && shown.has(link.second))
		.toSorted((left, right) => right.score - left.score);
	for (const link of ranked) {
		for (const person of [link.first, link.second]) {
			const count = counts.get(person) ?? 0;
			if (perPerson < 0 || count < perPerson) {
				kept.add(link);
			}
		}
		if (kept.has(link)) {
			counts.set(link.first, (counts.get(link.first) ?? 0) + 1);
			counts.set(link.second, (counts.get(link.second) ?? 0) + 1);
		}
	}
	return [...kept];
}

const legendStyles = stylex.create({
	wrap: { flexWrap: "wrap" },
});

function PeopleLegend({ teams }: { teams: { name: string; tone: number }[] }) {
	const { legend } = expertiseCopy;
	return (
		<>
			<ul className={clsx(board.legendRow)}>
				<li className={clsx(board.legendItem)}>
					<LegendSample shape="person" />
					{legend.person}
				</li>
			</ul>
			{teams.length === 0 ? null : (
				<>
					<p className={clsx(board.legendNote)}>{legend.team}</p>
					<ul {...stylex.props(board.legendRow, legendStyles.wrap)}>
						{teams.map((team) => (
							<li key={team.name} className={clsx(board.legendItem)}>
								<LegendSample shape="person" tone={team.tone} />
								{team.name}
							</li>
						))}
					</ul>
				</>
			)}
			<p className={clsx(board.legendNote, board.legendEdge)}>
				<LegendSample shape="person" />
				<LegendSample shape="personLarge" />
				{legend.score}
			</p>
			<p className={clsx(board.legendNote, board.legendEdge)}>
				<LegendSample shape="line" />
				<LegendSample shape="lineThick" />
				{legend.interact}
			</p>
		</>
	);
}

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

/** Who works with whom: one node for each person, and the strongest interaction links of each person. */
export function PeopleView({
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
	const { nodes, links, teams } = useMemo(() => {
		const linked = new Set(
			page.personLinks.flatMap((link) => [link.first, link.second]),
		);
		const hits = searchMatches(page, filter.search);
		const topPerson = Math.max(
			0,
			...page.people
				.filter((person) => filter.withLeft || !person.left)
				.map((person) => person.score),
		);
		const candidates = page.people.filter(
			(person) =>
				(filter.withLeft || !person.left) &&
				(person.score > 0 || linked.has(person.id)) &&
				reachesMinScore(person.score, topPerson, filter.minScore),
		);
		const related =
			filter.relations.length === 0
				? null
				: new Set(
						page.topicLinks
							.filter((link) => keepsRelation(link, filter.relations))
							.map((link) => link.person),
					);
		const shown = new Set(
			candidates
				.filter(
					(person) =>
						keepsTeam(person, filter.teams) &&
						(related === null || related.has(person.id)),
				)
				.map((person) => person.id),
		);
		const matchingPairs = strongestLinks(
			page.personLinks,
			shown,
			filter.linksPerPerson,
		);
		const pairs =
			hits === null
				? matchingPairs
				: matchingPairs.filter(
						(link) =>
							hits.people.has(link.first) || hits.people.has(link.second),
					);
		const ends = new Set(pairs.flatMap((link) => [link.first, link.second]));
		const people = candidates.filter(
			(person) =>
				shown.has(person.id) &&
				(hits === null || hits.people.has(person.id) || ends.has(person.id)),
		);
		const largest = Math.max(0, ...people.map((person) => person.score));
		const tones = teamTones(page.people);
		const strongest = Math.max(0, ...pairs.map((link) => link.score));
		const teams = [...tones].map(([name, tone]) => ({ name, tone }));
		return {
			nodes: people.map((person) =>
				personGraphNode(person, largest, tones, grouped),
			),
			teams,
			links: pairs.map((link): GraphLink => ({
				id: `${link.first}-${link.second}`,
				source: personNode(link.first),
				target: personNode(link.second),
				weight: share(link.score, strongest),
				dashed: false,
			})),
		};
	}, [page, filter, grouped]);
	if (nodes.length === 0) {
		return (
			<p className={clsx(styles.note)}>
				{filter.search.trim() === "" && filterCount(filter) === 0
					? expertiseCopy.noPeople
					: expertiseCopy.noMatch}
			</p>
		);
	}
	return (
		<div className={clsx(styles.split)}>
			<ExpertiseGraph
				id="expertise-people"
				nodes={nodes}
				links={links}
				{...graphPicks(picked, onPick)}
				label={expertiseCopy.views.people}
				legend={<PeopleLegend teams={teams} />}
			/>
			<Detail
				page={page}
				picked={picked.at(-1) ?? null}
				empty={expertiseCopy.pickPerson}
				onPick={pickOne(onPick)}
			/>
		</div>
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
			...(filter.topicCount === 0 ? [] : heads.filter(reachesTopic)),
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
		<div className={clsx(styles.split)}>
			<ExpertiseGraph
				id="expertise-topics"
				nodes={nodes}
				links={links}
				{...graphPicks(picked, onPick)}
				label={expertiseCopy.views.topics}
				legend={<TopicsLegend withPeople={filter.withPeople} />}
			/>
			<Detail
				page={page}
				picked={picked.at(-1) ?? null}
				empty={expertiseCopy.pickTopic}
				onPick={pickOne(onPick)}
			/>
		</div>
	);
}
