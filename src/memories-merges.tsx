import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";

import { Button } from "./button.tsx";
import { MemoryList, type Picked } from "./memories-cards.tsx";
import type { MemoryReviewAnswer, MemoryRow } from "./memories-page.ts";
import { styles } from "./memories-styles.ts";
import { memoriesCopy } from "./memories-terms.ts";
import { useMemoryReviewStart } from "./queries-memories.ts";
import { pageQuery } from "./queries-page.ts";
import type { SelectMode } from "./row-selection.ts";
import { stateTones } from "./state-tone.ts";
import { colours, measure, radius, space, type } from "./tokens.stylex.ts";
import { cards } from "./ui-styles.ts";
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
	track: {
		width: "100%",
	},
	group: {
		padding: space.sm,
		borderWidth: measure.hairline,
		borderStyle: "solid",
		borderColor: colours.line,
		borderRadius: radius.md,
	},
});

/** The groups of memories in search that the newest duplicates-only review of `repo` finds to hold one claim. */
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
	const progress = running ? (answer?.progress ?? null) : null;
	const status =
		answer === undefined
			? null
			: running
				? runningText(progress)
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
			{progress !== null && progress.total > 0 ? (
				<div
					{...stylex.props(cards.bar, mergeStyles.track)}
					role="progressbar"
					aria-valuenow={progress.checked}
					aria-valuemin={0}
					aria-valuemax={progress.total}
					aria-label={memoriesCopy.checkProgress}
				>
					<div
						{...stylex.props(
							cards.segment(`${(progress.checked / progress.total) * 100}%`),
							stateTones.inProgress,
						)}
					/>
				</div>
			) : null}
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

function runningText(progress: MemoryReviewAnswer["progress"]): string {
	if (progress?.step === "reading") {
		return memoriesCopy.reading;
	}
	if (progress?.step === "checking" && progress.total > 0) {
		return memoriesCopy.checked(progress.checked, progress.total);
	}
	return memoriesCopy.checking;
}
