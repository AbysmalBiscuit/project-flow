import * as stylex from "@stylexjs/stylex";
import { useState } from "react";

import { board } from "./board-styles.ts";
import {
	type ExpertiseFilter,
	filterCount,
	filterRelations,
	hasLeftData,
	noLimit,
	teamsOf,
} from "./expertise-filter.ts";
import type { ExpertisePage } from "./expertise-page.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { useHint } from "./hint.tsx";
import { FilterMenu } from "./project-filters.tsx";
import { Select } from "./select.tsx";
import { TextInput } from "./text-input.tsx";
import { clsx } from "./ui.ts";

const styles = stylex.create({
	fill: {
		width: "100%",
		minWidth: 0,
		maxWidth: "100%",
	},
});

/** The Expertise filter button and its menu of topic, relation, link and person choices. */
export function ExpertiseFilterMenu({
	page,
	filter,
	view,
	open,
	onOpen,
	onChange,
}: {
	page: ExpertisePage;
	filter: ExpertiseFilter;
	view: "people" | "topics";
	open: boolean;
	onOpen: (next: boolean) => void;
	onChange: (next: ExpertiseFilter) => void;
}) {
	const topLevel = page.topics
		.filter((topic) => topic.parent === null)
		.sort((a, b) => a.name.localeCompare(b.name));
	const [linksDraft, setLinksDraft] = useState<string | null>(null);
	const [topicDraft, setTopicDraft] = useState<string | null>(null);
	const [scoreDraft, setScoreDraft] = useState<string | null>(null);
	const minScoreHint = useHint(expertiseCopy.minScoreTip);
	const teams = teamsOf(page);
	return (
		<FilterMenu
			id="expertise-filter"
			label={expertiseCopy.filter}
			count={filterCount(filter)}
			open={open}
			onOpen={onOpen}
		>
			{(shift) => (
				<div
					id="expertise-filter-menu"
					{...stylex.props(board.menu, shift === 0 ? null : board.shift(shift))}
				>
					{view === "topics" ? (
						<>
							<p className={clsx(board.menuLabel)}>{expertiseCopy.topLevel}</p>
							<div className={clsx(board.menuRow, styles.fill)}>
								<Select
									width={styles.fill}
									aria-label={expertiseCopy.topLevel}
									value={filter.root ?? ""}
									options={[
										{ value: "", label: expertiseCopy.allTopLevel },
										...topLevel.map((topic) => ({
											value: topic.name,
											label: topic.name,
										})),
									]}
									onChange={(root) =>
										onChange({ ...filter, root: root === "" ? null : root })
									}
								/>
							</div>
							<label className={clsx(board.menuRow)}>
								<span>{expertiseCopy.showPeople}</span>
								<input
									id="expertise-with-people"
									type="checkbox"
									className={clsx(board.check)}
									checked={filter.withPeople}
									onChange={(event) =>
										onChange({ ...filter, withPeople: event.target.checked })
									}
								/>
							</label>
							<label
								className={clsx(board.menuRow)}
								htmlFor="expertise-topic-count"
							>
								<span>{expertiseCopy.topicsShown}</span>
								<TextInput
									id="expertise-topic-count"
									type="number"
									min={noLimit}
									width={board.age}
									aria-label={expertiseCopy.topicsShown}
									value={topicDraft ?? String(filter.topicCount)}
									onChange={(event) => {
										const raw = event.target.value;
										const typed = Number(raw);
										if (!Number.isInteger(typed)) {
											setTopicDraft(raw);
											return;
										}
										const topicCount = Math.max(noLimit, typed);
										setTopicDraft(
											topicCount === typed ? null : String(topicCount),
										);
										onChange({ ...filter, topicCount: topicCount });
									}}
								/>
							</label>
						</>
					) : null}
					{teams.length > 0 ? (
						<>
							<p className={clsx(board.menuLabel)}>{expertiseCopy.teams}</p>
							{teams.map((team) => (
								<label key={team} className={clsx(board.menuRow)}>
									<span data-team={team}>{team}</span>
									<input
										type="checkbox"
										className={clsx(board.check)}
										checked={filter.teams.includes(team)}
										onChange={(event) =>
											onChange({
												...filter,
												teams: event.target.checked
													? [...filter.teams, team]
													: filter.teams.filter((item) => item !== team),
											})
										}
									/>
								</label>
							))}
						</>
					) : null}
					<p className={clsx(board.menuLabel)}>{expertiseCopy.relations}</p>
					{filterRelations.map((relation) => (
						<label key={relation} className={clsx(board.menuRow)}>
							<span data-relation={relation}>{relation}</span>
							<input
								type="checkbox"
								className={clsx(board.check)}
								checked={filter.relations.includes(relation)}
								onChange={(event) =>
									onChange({
										...filter,
										relations: event.target.checked
											? [...filter.relations, relation]
											: filter.relations.filter((item) => item !== relation),
									})
								}
							/>
						</label>
					))}
					<label className={clsx(board.menuRow)} htmlFor="expertise-min-score">
						<span>{expertiseCopy.minScore}</span>
						<TextInput
							id="expertise-min-score"
							type="number"
							min={0}
							max={100}
							width={board.age}
							aria-label={expertiseCopy.minScore}
							{...minScoreHint.trigger}
							value={scoreDraft ?? String(filter.minScore)}
							onChange={(event) => {
								const raw = event.target.value;
								const minScore = Number(raw);
								if (
									raw.trim() === "" ||
									!Number.isInteger(minScore) ||
									minScore < 0 ||
									minScore > 100
								) {
									setScoreDraft(raw);
									return;
								}
								setScoreDraft(null);
								onChange({ ...filter, minScore });
							}}
						/>
					</label>
					{minScoreHint.bubble}
					{view === "people" ? (
						<>
							<label className={clsx(board.menuRow)} htmlFor="expertise-links">
								<span>{expertiseCopy.linksShown}</span>
								<TextInput
									id="expertise-links"
									type="number"
									min={noLimit}
									width={board.age}
									aria-label={expertiseCopy.linksShown}
									value={linksDraft ?? String(filter.linksPerPerson)}
									onChange={(event) => {
										const raw = event.target.value;
										const typed = Number(raw);
										if (!Number.isInteger(typed)) {
											setLinksDraft(raw);
											return;
										}
										const links = Math.max(noLimit, typed);
										setLinksDraft(links === typed ? null : String(links));
										onChange({ ...filter, linksPerPerson: links });
									}}
								/>
							</label>
							{hasLeftData(page) ? (
								<label className={clsx(board.menuRow)}>
									<span>{expertiseCopy.withLeft}</span>
									<input
										type="checkbox"
										className={clsx(board.check)}
										checked={filter.withLeft}
										onChange={(event) =>
											onChange({ ...filter, withLeft: event.target.checked })
										}
									/>
								</label>
							) : null}
						</>
					) : null}
				</div>
			)}
		</FilterMenu>
	);
}
