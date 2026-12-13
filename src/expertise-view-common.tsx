import {
	PersonCard,
	type Picked,
	type Picks,
	TopicCard,
} from "./expertise-cards.tsx";
import type { ExpertiseGroup } from "./expertise-filter.ts";
import type { GraphNode } from "./expertise-graph.tsx";
import type { ExpertisePage, ExpertPerson } from "./expertise-page.ts";
import { styles } from "./expertise-styles.ts";
import { clsx } from "./ui.ts";
/** True for a person who is still at the company. */
export function withLeftOff(page: ExpertisePage, personId: string): boolean {
	return page.people.find((person) => person.id === personId)?.left !== true;
}

export const personNode = (id: string) => `person:${id}`;
export const topicNode = (name: string) => `topic:${name}`;

export function pickOf(node: string): NonNullable<Picked> {
	const [kind, ...rest] = node.split(":");
	const id = rest.join(":");
	return kind === "topic" ? { kind, id } : { kind: "person", id };
}

export const nodeOf = (pick: NonNullable<Picked>) =>
	pick.kind === "person" ? personNode(pick.id) : topicNode(pick.id);

/** The props that tie a graph to the picks of the page. */
export function graphPicks(picked: Picks, onPick: (picked: Picks) => void) {
	return {
		picked: picked.map(nodeOf),
		onPick: (nodes: readonly string[]) => onPick(nodes.map(pickOf)),
	};
}

/** A card link picks only the node it names. */
export const pickOne =
	(onPick: (picked: Picks) => void) =>
	(pick: Picked): void =>
		onPick(pick === null ? [] : [pick]);

export const share = (value: number, largest: number) =>
	largest <= 0 ? 0 : Math.min(1, value / largest);

/** The index of each team, in name order, so a team keeps its colour between the views. */
export function teamTones(
	people: readonly ExpertPerson[],
): Map<string, number> {
	const teams = [...new Set(people.flatMap((person) => person.teams))].sort();
	return new Map(teams.map((team, index) => [team, index]));
}

/** The top-level ancestor of `name`, or `name` itself when it has no parent. */
export function topLevelOf(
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

/** The top-level topic each person knows best, by the summed score of their topic links under it. */
export function bestTopLevels(page: ExpertisePage): Map<string, string> {
	const parents = new Map(
		page.topics.map((topic) => [topic.name, topic.parent]),
	);
	const sums = new Map<string, Map<string, number>>();
	for (const link of page.topicLinks) {
		const top = topLevelOf(link.topic, parents);
		const own = sums.get(link.person) ?? new Map<string, number>();
		own.set(top, (own.get(top) ?? 0) + link.score);
		sums.set(link.person, own);
	}
	return new Map(
		[...sums].flatMap(([person, own]) => {
			const best = [...own].reduce<[string, number] | null>(
				(found, entry) =>
					found === null || entry[1] > found[1] ? entry : found,
				null,
			);
			return best === null ? [] : [[person, best[0]]];
		}),
	);
}

/** The groups the layout pulls a person towards: their teams, or the top-level topic they know best. */
export function personGroups(
	person: ExpertPerson,
	groupBy: ExpertiseGroup,
	bestTopics: ReadonlyMap<string, string>,
): readonly string[] | undefined {
	if (groupBy === "team") return person.teams;
	if (groupBy === "none") return undefined;
	const best = bestTopics.get(person.id);
	return best === undefined ? [] : [best];
}

export function personGraphNode(
	person: ExpertPerson,
	largest: number,
	tones: Map<string, number>,
	groups: readonly string[] | undefined,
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
		...(groups === undefined ? {} : { groups }),
	};
}

export function Detail({
	page,
	picked,
	onPick,
}: {
	page: ExpertisePage;
	picked: NonNullable<Picked>;
	onPick: (picked: Picked) => void;
}) {
	const topic =
		picked.kind === "topic"
			? page.topics.find((item) => item.name === picked.id)
			: undefined;
	return (
		<div className={clsx(styles.detail)}>
			{picked.kind === "person" ? (
				<PersonCard page={page} personId={picked.id} onPick={onPick} />
			) : topic === undefined ? null : (
				<TopicCard page={page} topic={topic} onPick={onPick} />
			)}
		</div>
	);
}
