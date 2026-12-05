import { useMemo, useState } from "react";

import { Button } from "./button.tsx";
import { PersonCard, type Picked, TopicCard } from "./expertise-cards.tsx";
import {
	ExpertiseGraph,
	type GraphLink,
	type GraphNode,
} from "./expertise-graph.tsx";
import type {
	ExpertisePage,
	ExpertPerson,
	ExpertTopic,
	PersonLink,
} from "./expertise-page.ts";
import { styles } from "./expertise-styles.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { listDetail } from "./list-detail-styles.ts";
import { Select } from "./select.tsx";
import { clsx } from "./ui.ts";

export type { Picked };

/** True for a person who is still at the company. */
function withLeftOff(page: ExpertisePage, personId: string): boolean {
	return page.people.find((person) => person.id === personId)?.left !== true;
}

/** The strongest links that the people graph draws for each person. */
const linksPerPerson = 4;

/** The topics that the topic graph draws besides the top-level topics, or the topics under a picked top-level topic. */
const shownTopics = 40;

/** The people that the topic graph draws for each topic. */
const peoplePerTopic = 3;

const personNode = (id: string) => `person:${id}`;
const topicNode = (name: string) => `topic:${name}`;

function pickedOf(node: string | null): Picked {
	if (node === null) return null;
	const [kind, ...rest] = node.split(":");
	const id = rest.join(":");
	return kind === "topic" ? { kind, id } : { kind: "person", id };
}

function nodeOf(picked: Picked): string | null {
	if (picked === null) return null;
	return picked.kind === "person"
		? personNode(picked.id)
		: topicNode(picked.id);
}

const share = (value: number, largest: number) =>
	largest <= 0 ? 0 : Math.min(1, value / largest);

/** The index of each team, in name order, so a team keeps its colour between the views. */
function teamTones(people: readonly ExpertPerson[]): Map<string, number> {
	const teams = [
		...new Set(
			people.flatMap((person) => (person.team === null ? [] : [person.team])),
		),
	].sort();
	return new Map(teams.map((team, index) => [team, index]));
}

function personGraphNode(
	person: ExpertPerson,
	largest: number,
	tones: Map<string, number>,
): GraphNode {
	return {
		id: personNode(person.id),
		label: person.name,
		meta: person.team,
		kind: "person",
		size: share(person.score, largest),
		tone: person.team === null ? null : (tones.get(person.team) ?? null),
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
		<div className={clsx(listDetail.sticky)}>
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
			if (count < perPerson) {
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

/** Who works with whom: one node for each person, and the strongest interaction links of each person. */
export function PeopleView({
	page,
	picked,
	onPick,
}: {
	page: ExpertisePage;
	picked: Picked;
	onPick: (picked: Picked) => void;
}) {
	const [withLeft, setWithLeft] = useState(false);
	const leftCount = page.people.filter((person) => person.left).length;
	const { nodes, links } = useMemo(() => {
		const linked = new Set(
			page.personLinks.flatMap((link) => [link.first, link.second]),
		);
		const people = page.people.filter(
			(person) =>
				(withLeft || !person.left) &&
				(person.score > 0 || linked.has(person.id)),
		);
		const shown = new Set(people.map((person) => person.id));
		const largest = Math.max(0, ...people.map((person) => person.score));
		const tones = teamTones(page.people);
		const pairs = strongestLinks(page.personLinks, shown, linksPerPerson);
		const strongest = Math.max(0, ...pairs.map((link) => link.score));
		return {
			nodes: people.map((person) => personGraphNode(person, largest, tones)),
			links: pairs.map((link): GraphLink => ({
				id: `${link.first}-${link.second}`,
				source: personNode(link.first),
				target: personNode(link.second),
				weight: share(link.score, strongest),
				dashed: false,
			})),
		};
	}, [page, withLeft]);
	const tools =
		leftCount === 0 ? null : (
			<div className={clsx(styles.tools)}>
				<Button
					label={expertiseCopy.showLeft(leftCount)}
					pressed={withLeft}
					onClick={() => setWithLeft(!withLeft)}
				/>
			</div>
		);
	if (nodes.length === 0) {
		return (
			<>
				{tools}
				<p className={clsx(styles.note)}>{expertiseCopy.noPeople}</p>
			</>
		);
	}
	return (
		<>
			{tools}
			<div className={clsx(styles.split)}>
				<ExpertiseGraph
					nodes={nodes}
					links={links}
					picked={nodeOf(picked)}
					onPick={(node) => onPick(pickedOf(node))}
					label={expertiseCopy.views.people}
				/>
				<Detail
					page={page}
					picked={picked}
					empty={expertiseCopy.pickPerson}
					onPick={onPick}
				/>
			</div>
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

/** Who knows what: topics under their parents, and each person on the topics they know. */
export function TopicsView({
	page,
	picked,
	onPick,
	root,
	onRoot,
}: {
	page: ExpertisePage;
	picked: Picked;
	onPick: (picked: Picked) => void;
	root: string | null;
	onRoot: (root: string | null) => void;
}) {
	const roots = useMemo(
		() =>
			page.topics
				.filter((topic) => topic.parent === null)
				.map((topic) => topic.name)
				.sort(),
		[page],
	);
	const { nodes, links } = useMemo(() => {
		const scored = page.topics.filter((topic) => topic.score > 0);
		const candidates =
			root === null
				? scored
				: scored.filter((topic) =>
						topicsUnder(page.topics, root).has(topic.name),
					);
		const heads = page.topics.filter((topic) =>
			root === null ? topic.parent === null : topic.name === root,
		);
		const topics = [
			...heads,
			...candidates
				.filter((topic) => !heads.includes(topic))
				.toSorted((left, right) => right.score - left.score)
				.slice(0, shownTopics),
		];
		const shown = new Set(topics.map((topic) => topic.name));
		const parents = new Map(
			page.topics.map((topic) => [topic.name, topic.parent]),
		);
		const knowing = [
			...Map.groupBy(
				page.topicLinks.filter(
					(link) => shown.has(link.topic) && link.score > 0,
				),
				(link) => link.topic,
			).values(),
		].flatMap((links) =>
			links
				.filter((link) => withLeftOff(page, link.person))
				.toSorted((left, right) => right.score - left.score)
				.slice(0, peoplePerTopic),
		);
		const peopleIds = new Set(knowing.map((link) => link.person));
		const people = page.people.filter((person) => peopleIds.has(person.id));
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
					personGraphNode(person, largestPerson, tones),
				),
			],
			links: [...parentLinks, ...knowLinks],
		};
	}, [page, root]);
	return (
		<>
			<div className={clsx(styles.tools)}>
				<Select
					aria-label={expertiseCopy.topLevel}
					value={root ?? ""}
					options={[
						{ value: "", label: expertiseCopy.allTopLevel },
						...roots.map((name) => ({ value: name, label: name })),
					]}
					onChange={(next) => onRoot(next === "" ? null : next)}
				/>
			</div>
			{nodes.length === 0 ? (
				<p className={clsx(styles.note)}>{expertiseCopy.noTopics}</p>
			) : (
				<div className={clsx(styles.split)}>
					<ExpertiseGraph
						nodes={nodes}
						links={links}
						picked={nodeOf(picked)}
						onPick={(node) => onPick(pickedOf(node))}
						label={expertiseCopy.views.topics}
					/>
					<Detail
						page={page}
						picked={picked}
						empty={expertiseCopy.pickTopic}
						onPick={onPick}
					/>
				</div>
			)}
		</>
	);
}
