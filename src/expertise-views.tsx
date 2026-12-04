import { useMemo } from "react";

import {
	ExpertiseGraph,
	type GraphLink,
	type GraphNode,
} from "./expertise-graph.tsx";
import type {
	ExpertisePage,
	ExpertPerson,
	ExpertTopic,
	TopicLink,
} from "./expertise-page.ts";
import { styles } from "./expertise-styles.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { listDetail } from "./list-detail-styles.ts";
import { Card, Pill } from "./memories-cards.tsx";
import { Select } from "./select.tsx";
import { clsx } from "./ui.ts";

/** A picked node: a person id, or a topic name. */
export type Picked = { kind: "person" | "topic"; id: string } | null;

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

function PersonCard({
	page,
	personId,
	onPick,
}: {
	page: ExpertisePage;
	personId: string;
	onPick: (picked: Picked) => void;
}) {
	const person = page.people.find((item) => item.id === personId);
	if (person === undefined) {
		return null;
	}
	const names = new Map(page.people.map((item) => [item.id, item.name]));
	const known = page.topicLinks.filter((link) => link.person === personId);
	const partners = page.personLinks.filter(
		(link) => link.first === personId || link.second === personId,
	);
	return (
		<Card
			title={person.name}
			head={
				<>
					{person.team === null ? null : <Pill>{person.team}</Pill>}
					{person.role === null ? null : <Pill>{person.role}</Pill>}
				</>
			}
		>
			<p className={clsx(styles.soft)}>{expertiseCopy.score(person.score)}</p>
			<h3 className={clsx(styles.kicker)}>{expertiseCopy.knows}</h3>
			{known.length === 0 ? (
				<p className={clsx(styles.note)}>{expertiseCopy.noKnown}</p>
			) : (
				<ul className={clsx(styles.list)}>
					{known.map((link) => (
						<li key={link.topic} className={clsx(styles.item)}>
							<button
								type="button"
								className={clsx(styles.pick)}
								onClick={() => onPick({ kind: "topic", id: link.topic })}
							>
								{link.topic}
							</button>
							<span className={clsx(styles.soft)}>
								{link.relations.join(", ")}
							</span>
							{link.notInvolved ? (
								<Pill>{expertiseCopy.notInvolved}</Pill>
							) : null}
							{link.pinned && !link.notInvolved ? (
								<Pill>{expertiseCopy.pinned}</Pill>
							) : null}
							<span className={clsx(styles.right)}>
								{link.score.toFixed(2)}
							</span>
						</li>
					))}
				</ul>
			)}
			<h3 className={clsx(styles.kicker)}>{expertiseCopy.worksWith}</h3>
			{partners.length === 0 ? (
				<p className={clsx(styles.note)}>{expertiseCopy.noLinks}</p>
			) : (
				<ul className={clsx(styles.list)}>
					{partners.map((link) => {
						const other = link.first === personId ? link.second : link.first;
						return (
							<li key={other} className={clsx(styles.item)}>
								<button
									type="button"
									className={clsx(styles.pick)}
									onClick={() => onPick({ kind: "person", id: other })}
								>
									{names.get(other) ?? other}
								</button>
								<span className={clsx(styles.soft)}>
									{expertiseCopy.interactions(link.interactions, link.threads)}
								</span>
								<span className={clsx(styles.right)}>
									{link.score.toFixed(2)}
								</span>
							</li>
						);
					})}
				</ul>
			)}
		</Card>
	);
}

function Evidence({ link }: { link: TopicLink }) {
	return (
		<ul className={clsx(styles.evidence)}>
			{link.evidence.slice(0, 3).map((item) => (
				<li key={`${item.link}-${item.relation}`} className={clsx(styles.item)}>
					<a
						className={clsx(styles.link)}
						href={item.link}
						target="_blank"
						rel="noreferrer"
					>
						{item.kind}
					</a>
					<span className={clsx(styles.soft)}>
						{`${item.relation}, ${item.at.slice(0, 10)}`}
					</span>
				</li>
			))}
		</ul>
	);
}

function TopicCard({
	page,
	topic,
	onPick,
}: {
	page: ExpertisePage;
	topic: ExpertTopic;
	onPick: (picked: Picked) => void;
}) {
	const names = new Map(page.people.map((item) => [item.id, item.name]));
	const experts = page.topicLinks.filter((link) => link.topic === topic.name);
	const children = page.topics.filter((item) => item.parent === topic.name);
	return (
		<Card
			title={topic.name}
			head={topic.parent === null ? null : <Pill>{topic.parent}</Pill>}
		>
			{topic.description === null ? null : (
				<p className={clsx(styles.text)}>{topic.description}</p>
			)}
			<h3 className={clsx(styles.kicker)}>{expertiseCopy.people}</h3>
			{experts.length === 0 ? (
				<p className={clsx(styles.note)}>{expertiseCopy.noExperts}</p>
			) : (
				<ul className={clsx(styles.list)}>
					{experts.map((link) => (
						<li key={link.person} className={clsx(styles.item)}>
							<button
								type="button"
								className={clsx(styles.pick)}
								onClick={() => onPick({ kind: "person", id: link.person })}
							>
								{names.get(link.person) ?? link.person}
							</button>
							<span className={clsx(styles.soft)}>
								{link.relations.join(", ")}
							</span>
							{link.notInvolved ? (
								<Pill>{expertiseCopy.notInvolved}</Pill>
							) : null}
							<span className={clsx(styles.right)}>
								{link.score.toFixed(2)}
							</span>
							<Evidence link={link} />
						</li>
					))}
				</ul>
			)}
			{children.length === 0 ? null : (
				<>
					<h3 className={clsx(styles.kicker)}>{expertiseCopy.topicsUnder}</h3>
					<ul className={clsx(styles.list)}>
						{children.map((child) => (
							<li key={child.name} className={clsx(styles.item)}>
								<button
									type="button"
									className={clsx(styles.pick)}
									onClick={() => onPick({ kind: "topic", id: child.name })}
								>
									{child.name}
								</button>
							</li>
						))}
					</ul>
				</>
			)}
		</Card>
	);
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

/** Who works with whom: one node for each person, one link for the interactions of each pair. */
export function PeopleView({
	page,
	picked,
	onPick,
}: {
	page: ExpertisePage;
	picked: Picked;
	onPick: (picked: Picked) => void;
}) {
	const { nodes, links } = useMemo(() => {
		const linked = new Set(
			page.personLinks.flatMap((link) => [link.first, link.second]),
		);
		const people = page.people.filter(
			(person) => !person.left && (person.score > 0 || linked.has(person.id)),
		);
		const shown = new Set(people.map((person) => person.id));
		const largest = Math.max(0, ...people.map((person) => person.score));
		const tones = teamTones(page.people);
		const pairs = page.personLinks.filter(
			(link) => shown.has(link.first) && shown.has(link.second),
		);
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
	}, [page]);
	if (nodes.length === 0) {
		return <p className={clsx(styles.note)}>{expertiseCopy.noPeople}</p>;
	}
	return (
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
	);
}

/** The topics under `root`, or every topic when `root` is null. */
function topicsUnder(
	topics: readonly ExpertTopic[],
	root: string | null,
): Set<string> {
	if (root === null) {
		return new Set(topics.map((topic) => topic.name));
	}
	const found = new Set([root]);
	let grew = true;
	while (grew) {
		grew = false;
		for (const topic of topics) {
			if (
				topic.parent !== null &&
				found.has(topic.parent) &&
				!found.has(topic.name)
			) {
				found.add(topic.name);
				grew = true;
			}
		}
	}
	return found;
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
		const under = topicsUnder(page.topics, root);
		const knowing = page.topicLinks.filter(
			(link) => under.has(link.topic) && link.score > 0,
		);
		const known = new Set(knowing.map((link) => link.topic));
		const topics = page.topics.filter(
			(topic) =>
				under.has(topic.name) &&
				(known.has(topic.name) ||
					page.topics.some(
						(child) => child.parent === topic.name && known.has(child.name),
					)),
		);
		const shownTopics = new Set(topics.map((topic) => topic.name));
		const peopleIds = new Set(knowing.map((link) => link.person));
		const people = page.people.filter(
			(person) => peopleIds.has(person.id) && !person.left,
		);
		const shownPeople = new Set(people.map((person) => person.id));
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
		const parentLinks = topics.flatMap((topic): GraphLink[] =>
			topic.parent !== null && shownTopics.has(topic.parent)
				? [
						{
							id: `parent-${topic.name}`,
							source: topicNode(topic.parent),
							target: topicNode(topic.name),
							weight: 0.6,
							dashed: true,
						},
					]
				: [],
		);
		const knowLinks = knowing
			.filter(
				(link) => shownPeople.has(link.person) && shownTopics.has(link.topic),
			)
			.map((link): GraphLink => ({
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
					aria-label={expertiseCopy.team}
					value={root ?? ""}
					options={[
						{ value: "", label: expertiseCopy.allTeams },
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
