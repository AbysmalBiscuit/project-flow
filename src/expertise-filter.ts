import type { Configuration } from "./configuration.ts";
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

/** The views of the Expertise tab. */
export const expertiseViews = ["people", "topics", "review"] as const;

/** How the Expertise graphs group their nodes: people by team, or topics and people by top-level topic. */
export const expertiseGroups = ["none", "team", "topic"] as const;

/** The Expertise tab as the configuration file keeps it. */
export type ExpertiseView = Configuration["expertiseView"];

/** The state of the Expertise filter menu and the search bar. A max of `noLimit` shows every item, and `minScore` is a percent of the top score. */
export type ExpertiseFilter = ExpertiseView["filter"];

/** A grouping of the Expertise graphs. */
export type ExpertiseGroup = ExpertiseView["groupBy"];

/** The count that means no limit in a max field. */
export const noLimit = 0;

/** The first `limit` items, or every item when `limit` is `noLimit`. */
export function upTo<Item>(items: readonly Item[], limit: number): Item[] {
	return limit === noLimit ? [...items] : items.slice(0, limit);
}

/** The filter state of a fresh Expertise tab. */
export const defaultFilter = {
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

/** The Expertise tab of a fresh configuration. */
export const expertiseViewDefaults = {
	view: "people" as const,
	groupBy: "none" as const,
	filter: defaultFilter,
};

/** The number of filters that differ from the default, for the filter button badge. */
export function filterCount(filter: ExpertiseFilter): number {
	return [
		filter.root !== null,
		filter.relations.length > 0,
		filter.teams.length > 0,
		filter.withLeft,
		filter.withPeople !== defaultFilter.withPeople,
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
	const teams = new Set(page.people.flatMap((person) => person.teams));
	return [...teams].sort((a, b) => a.localeCompare(b));
}

/** True when no team is picked, or when the person is on a picked team. */
export function keepsTeam(
	person: ExpertPerson,
	teams: readonly string[],
): boolean {
	if (teams.length === 0) return true;
	return person.teams.some((team) => teams.includes(team));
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
