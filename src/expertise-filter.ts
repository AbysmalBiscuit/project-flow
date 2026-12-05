import type {
	ExpertisePage,
	ExpertPerson,
	TopicLink,
} from "./expertise-page.ts";

/** The relations a topic link can carry, in the order the filter menu lists them. */
export const filterRelations = [
	"works_on",
	"owns",
	"decided",
	"answered",
	"asked_about",
] as const;

/** The state of the Expertise filter menu and the search bar. */
export type ExpertiseFilter = {
	search: string;
	root: string | null;
	relations: string[];
	/** The teams shown; empty shows every team. */
	teams: string[];
	withPeople: boolean;
	withLeft: boolean;
	/** The most topics shown. -1 shows every one, 0 shows none. */
	topicCount: number;
	/** The most links shown per person. -1 shows every one, 0 shows none. */
	linksPerPerson: number;
	/** The smallest score shown, as a percent of the top score, from 0 to 100. */
	minScore: number;
};

/** The count that means no limit in a max field. */
export const noLimit = -1;

/** The first `limit` items, or every item when `limit` is negative. */
export function upTo<Item>(items: readonly Item[], limit: number): Item[] {
	return limit < 0 ? [...items] : items.slice(0, limit);
}

/** The filter state of a fresh Expertise tab. */
export const defaultFilter: ExpertiseFilter = {
	search: "",
	root: null,
	relations: [],
	teams: [],
	withPeople: true,
	withLeft: false,
	topicCount: 40,
	linksPerPerson: 4,
	minScore: 0,
};

/** The number of filters that differ from the default, for the filter button badge. */
export function filterCount(filter: ExpertiseFilter): number {
	return [
		filter.root !== null,
		filter.relations.length > 0,
		filter.teams.length > 0,
		filter.withLeft,
		filter.topicCount !== defaultFilter.topicCount,
		filter.linksPerPerson !== defaultFilter.linksPerPerson,
		filter.minScore > 0,
	].filter(Boolean).length;
}

/** True when the score reaches the minimum share of the top score. Always true when minScore is 0. */
export function reachesMinScore(
	score: number,
	top: number,
	minScore: number,
): boolean {
	return minScore === 0 || score >= (top * minScore) / 100;
}

/** True when the page has a person who left and who has a score or an interaction. */
export function hasLeftData(page: ExpertisePage): boolean {
	const linked = new Set(
		page.personLinks.flatMap((link) => [link.first, link.second]),
	);
	return page.people.some(
		(person) => person.left && (person.score > 0 || linked.has(person.id)),
	);
}

/** True when the link carries one of the relations, or when no relation is picked. */
export function keepsRelation(
	link: TopicLink,
	relations: readonly string[],
): boolean {
	if (relations.length === 0) return true;
	return link.relations.some((relation) => relations.includes(relation));
}

/** The teams of the people, in name order. */
export function teamsOf(page: ExpertisePage): string[] {
	const teams = new Set(
		page.people.flatMap((person) =>
			person.team === null ? [] : [person.team],
		),
	);
	return [...teams].sort((a, b) => a.localeCompare(b));
}

/** True when no team is picked, or when the person is on a picked team. */
export function keepsTeam(
	person: ExpertPerson,
	teams: readonly string[],
): boolean {
	if (teams.length === 0) return true;
	return person.team !== null && teams.includes(person.team);
}

/** The people and topics that match the search, or null when the search is empty. */
export function searchMatches(
	page: ExpertisePage,
	search: string,
): { people: Set<string>; topics: Set<string> } | null {
	const term = search.trim().toLowerCase();
	if (term === "") return null;
	return {
		people: new Set(
			page.people
				.filter((person) => person.name.toLowerCase().includes(term))
				.map((person) => person.id),
		),
		topics: new Set(
			page.topics
				.filter((topic) => topic.name.toLowerCase().includes(term))
				.map((topic) => topic.name),
		),
	};
}
