import * as stylex from "@stylexjs/stylex";
import { useMemo } from "react";

import { board } from "./board-styles.ts";
import type { Picks } from "./expertise-cards.tsx";
import {
	type ExpertiseFilter,
	type ExpertiseGroup,
	filterCount,
	keepsRelation,
	keepsTeam,
	noLimit,
	reachesMinScore,
	searchMatches,
} from "./expertise-filter.ts";
import {
	ExpertiseGraph,
	type GraphLink,
	LegendSample,
} from "./expertise-graph.tsx";
import type { ExpertisePage, PersonLink } from "./expertise-page.ts";
import { styles } from "./expertise-styles.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import {
	bestTopLevels,
	Detail,
	graphPicks,
	personGraphNode,
	personGroups,
	personNode,
	pickOne,
	share,
	teamTones,
} from "./expertise-view-common.tsx";
import { Hint } from "./hint.tsx";
import { clsx } from "./ui.ts";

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
			if (perPerson === noLimit || count < perPerson) {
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
				<Hint tip={expertiseCopy.scoreTip}>{legend.score}</Hint>
			</p>
			<p className={clsx(board.legendNote, board.legendEdge)}>
				<LegendSample shape="line" />
				<LegendSample shape="lineThick" />
				<Hint tip={expertiseCopy.worksWithTip}>{legend.interact}</Hint>
			</p>
		</>
	);
}

/** Who works with whom: one node for each person, and the strongest interaction links of each person. */
export function PeopleView({
	page,
	picked,
	onPick,
	filter,
	groupBy,
}: {
	page: ExpertisePage;
	picked: Picks;
	onPick: (picked: Picks) => void;
	filter: ExpertiseFilter;
	groupBy: ExpertiseGroup;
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
		const bestTopics = bestTopLevels(page);
		const strongest = Math.max(0, ...pairs.map((link) => link.score));
		const teams = [...tones].map(([name, tone]) => ({ name, tone }));
		return {
			nodes: people.map((person) =>
				personGraphNode(
					person,
					largest,
					tones,
					personGroups(person, groupBy, bestTopics),
				),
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
	}, [page, filter, groupBy]);
	const last = picked.at(-1);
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
		<div className={clsx(styles.split, last === undefined && styles.splitSolo)}>
			<ExpertiseGraph
				id="expertise-people"
				nodes={nodes}
				links={links}
				{...graphPicks(picked, onPick)}
				label={expertiseCopy.views.people}
				legend={<PeopleLegend teams={teams} />}
			/>
			{last === undefined ? null : (
				<Detail page={page} picked={last} onPick={pickOne(onPick)} />
			)}
		</div>
	);
}
