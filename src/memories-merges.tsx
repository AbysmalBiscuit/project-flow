import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";

import { Button } from "./button.tsx";
import { MemoryList, type Picked, type SelectMode } from "./memories-cards.tsx";
import type { MemoryRow } from "./memories-page.ts";
import { styles } from "./memories-styles.ts";
import { memoriesCopy } from "./memories-terms.ts";
import { useMemoryReviewStart } from "./queries-memories.ts";
import { pageQuery } from "./queries-page.ts";
import { colours, measure, radius, space, type } from "./tokens.stylex.ts";
import { clsx } from "./ui.ts";

const mergeStyles = stylex.create({
	stack: {
		display: "flex",
		flexDirection: "column",
		gap: space.md,
	},
	bar: {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		gap: space.sm,
		color: colours.inkSoft,
		fontSize: type.small,
	},
	group: {
		padding: space.sm,
		borderWidth: measure.hairline,
		borderStyle: "solid",
		borderColor: colours.line,
		borderRadius: radius.md,
	},
});

/** The groups of memories in search that the newest checks-only review of `repo` finds to hold one claim. */
export function SuggestedMerges({
	repo,
	picked,
	selected,
	onPick,
	onSelect,
	onSelectGroup,
	onRows,
}: {
	repo: string;
	picked: Picked | null;
	selected: readonly string[];
	onPick: (picked: Picked) => void;
	onSelect: (id: string, mode: SelectMode) => void;
	onSelectGroup: (ids: readonly string[]) => void;
	/** Takes the rows that the groups show, so a selection keeps them. */
	onRows: (rows: readonly MemoryRow[]) => void;
}) {
	const review = useQuery(pageQuery.memoryReview(repo));
	const start = useMemoryReviewStart(repo);
	const answer = review.data;
	const groups = answer?.groups ?? [];
	onRows(groups.flat());
	const running = answer?.state === "running" || start.isPending;
	const status =
		answer === undefined
			? null
			: running
				? memoriesCopy.checking
				: answer.state === "failed"
					? memoriesCopy.checkFailed(answer.error ?? "")
					: answer.state === "none"
						? memoriesCopy.noReview
						: groups.length === 0
							? memoriesCopy.noMerges
							: null;
	return (
		<div className={clsx(mergeStyles.stack)}>
			<div className={clsx(mergeStyles.bar)}>
				<Button
					label={
						answer === undefined || answer.state === "none"
							? memoriesCopy.findMerges
							: memoriesCopy.findAgain
					}
					tooltip={memoriesCopy.findMergesTip}
					disabled={running}
					onClick={() => start.mutate()}
				/>
				{status === null ? null : <span>{status}</span>}
			</div>
			{start.isError ? (
				<p className={clsx(styles.warn)}>{start.error.message}</p>
			) : null}
			{groups.map((group) => (
				<section
					key={group.map((row) => row.id).join(" ")}
					className={clsx(mergeStyles.group)}
				>
					<div className={clsx(mergeStyles.bar)}>
						<span>{memoriesCopy.group(group.length)}</span>
						<Button
							label={memoriesCopy.selectGroup}
							tooltip={memoriesCopy.selectGroupTip}
							tone="quiet"
							onClick={() => onSelectGroup(group.map((row) => row.id))}
						/>
					</div>
					<MemoryList
						rows={group}
						repo={repo}
						picked={picked}
						selected={selected}
						onPick={onPick}
						onSelect={onSelect}
						blank={0}
					/>
				</section>
			))}
		</div>
	);
}
