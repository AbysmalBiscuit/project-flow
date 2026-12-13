import {
	PersonCard,
	type Picked,
	type Picks,
	TopicCard,
} from "./expertise-cards.tsx";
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

export function personGraphNode(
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
