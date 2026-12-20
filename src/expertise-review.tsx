import { type ReactNode, useState } from "react";

import { Button } from "./button.tsx";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { markdownTable, useCopyRows } from "./copy-rows.ts";
import type {
	BatchVerdict,
	ExpertisePage,
	MergeDecision,
	MergeProposal,
	ReviewAssertion,
	ReviewBatch,
} from "./expertise-page.ts";
import { styles } from "./expertise-styles.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { Card, Pill } from "./memories-cards.tsx";
import { runTime } from "./panel-sections.tsx";
import { useBatchVerdicts, useMergeDecisions } from "./queries-expertise.ts";
import {
	pressWithoutFocus,
	type RowSelection,
	useRowSelection,
} from "./row-selection.ts";
import {
	type Column,
	ColumnHeads,
	type SelectableRow,
	SelectableTable,
} from "./selectable-table.tsx";
import { useShortcut } from "./shortcuts.ts";
import { tableStyles } from "./table-styles.ts";
import { selectionCopy } from "./terms.ts";
import { TextInput } from "./text-input.tsx";
import { clsx } from "./ui.ts";

const mergeColumns: readonly Column[] = [
	{ name: "Topic", tip: expertiseCopy.mergedTip },
	{ name: "Into", tip: expertiseCopy.keptTip },
	{ name: "Similarity", tip: expertiseCopy.similarityTip },
	{ name: "Live assertions", tip: expertiseCopy.mergeCountsTip },
];
const batchColumns: readonly Column[] = [
	{ name: "Assertions" },
	{ name: "People" },
	{ name: "Topics" },
	{ name: "Created" },
];
const assertionColumns: readonly Column[] = [
	{ name: "Person" },
	{ name: "Relation" },
	{ name: "Topic" },
	{ name: "Evidence" },
	{ name: "Author" },
];

/** The names that a batch row shows before it counts the rest. */
const namesShown = 3;

type TextCells = readonly [string, ...string[]];

/** The proposal in the direction that keeps its other topic. */
const turnedAround = (merge: MergeProposal): MergeProposal => ({
	...merge,
	merged: merge.kept,
	kept: merge.merged,
	mergedCount: merge.keptCount,
	keptCount: merge.mergedCount,
});

const mergeCells = (merge: MergeProposal): TextCells => [
	merge.merged,
	merge.kept,
	merge.similarity.toFixed(2),
	expertiseCopy.mergeCounts(merge.mergedCount, merge.keptCount),
];

const batchCells = (batch: ReviewBatch): TextCells => [
	String(batch.assertions.length),
	firstNames(batch.assertions.map((row) => row.personName)),
	firstNames(batch.assertions.map((row) => row.topic)),
	runTime(batch.createdAt),
];

/** A table of what waits for a decision, and how the last decision went. */
function ReviewCard({
	title,
	tools,
	empty,
	columns,
	rows,
	selection,
	actions,
	deciding,
	failures,
}: {
	title: string;
	/** Sits beside the title. */
	tools?: ReactNode;
	empty: string;
	columns: readonly Column[];
	rows: readonly SelectableRow[];
	selection: RowSelection;
	actions: ReactNode;
	deciding: boolean;
	failures: readonly string[];
}) {
	return (
		<Card
			title={title}
			head={
				<>
					<Pill>{String(rows.length)}</Pill>
					{tools}
				</>
			}
		>
			{rows.length === 0 ? (
				<p className={clsx(styles.note)}>{empty}</p>
			) : (
				<SelectableTable
					columns={columns}
					rows={rows}
					selection={selection}
					actions={actions}
				/>
			)}
			{failures.map((failure) => (
				<p key={failure} className={clsx(styles.warn)}>
					{failure}
				</p>
			))}
			{deciding ? (
				<p role="status" className={clsx(styles.note)}>
					{expertiseCopy.applying}
				</p>
			) : null}
		</Card>
	);
}

function Merges({
	merges,
	turned,
	onTurn,
	selection,
	search,
	onSearch,
}: {
	/** The proposals that match `search`, each in the direction that a confirm applies. */
	merges: MergeProposal[];
	/** The proposals whose direction a person turned around. */
	turned: ReadonlySet<string>;
	onTurn: (ids: readonly string[]) => void;
	selection: RowSelection;
	search: string;
	onSearch: (search: string) => void;
}) {
	const decisions = useMergeDecisions();
	const errors = new Map(
		(decisions.data ?? []).map((outcome) => [outcome.id, outcome.error]),
	);
	const count = selection.selected.length;
	const decide = (decision: MergeDecision) =>
		decisions.mutate(
			merges
				.filter((merge) => selection.has(merge.id))
				.map(({ id, kept }) =>
					decision === "confirm" && turned.has(id)
						? { id, decision, kept }
						: { id, decision },
				),
			{
				onSuccess: (outcomes) =>
					selection.drop(
						outcomes.flatMap((outcome) =>
							outcome.error === null ? [outcome.id] : [],
						),
					),
			},
		);
	return (
		<ReviewCard
			title={expertiseCopy.merges}
			tools={
				<>
					<TextInput
						type="search"
						icon="search"
						aria-label={expertiseCopy.searchMerges}
						placeholder={expertiseCopy.searchMerges}
						value={search}
						onChange={(event) => onSearch(event.target.value)}
					/>
					<Button
						id="expertise-select-all-merges"
						label={selectionCopy.selectAll(merges.length)}
						tooltip={expertiseCopy.selectAllMergesTip}
						disabled={count === merges.length}
						onMouseDown={pressWithoutFocus}
						onClick={selection.selectAll}
					/>
				</>
			}
			empty={
				search.trim() === ""
					? expertiseCopy.noMerges
					: expertiseCopy.noMergeMatch
			}
			columns={mergeColumns}
			rows={merges.map((merge) => {
				const error = errors.get(merge.id) ?? null;
				const [topic, into, ...rest] = mergeCells(merge);
				return {
					id: merge.id,
					label: merge.merged,
					cells: [
						topic,
						<span key="into" className={clsx(styles.into)}>
							<Button
								icon="swap"
								name={expertiseCopy.keepOther}
								tooltip={expertiseCopy.keepInstead(merge.merged)}
								tone="quiet"
								pressed={turned.has(merge.id)}
								disabled={decisions.isPending}
								onMouseDown={pressWithoutFocus}
								onClick={() => onTurn([merge.id])}
							/>
							{into}
						</span>,
						...rest,
					],
					note:
						error === null ? null : (
							<p className={clsx(styles.warn)}>{error}</p>
						),
				};
			})}
			selection={selection}
			deciding={decisions.isPending}
			failures={decisions.error === null ? [] : [decisions.error.message]}
			actions={
				<>
					<Button
						id="expertise-confirm-merges"
						label={expertiseCopy.confirm(count)}
						tone="primary"
						disabled={decisions.isPending}
						onClick={() => decide("confirm")}
					/>
					<Button
						id="expertise-reject-merges"
						label={expertiseCopy.reject(count)}
						disabled={decisions.isPending}
						onClick={() => decide("reject")}
					/>
					<Button
						id="expertise-swap-merges"
						icon="swap"
						label={expertiseCopy.swap(count)}
						tooltip={expertiseCopy.swapTip}
						disabled={decisions.isPending}
						onMouseDown={pressWithoutFocus}
						onClick={() => onTurn(selection.selected)}
					/>
				</>
			}
		/>
	);
}

function BatchAssertions({ rows }: { rows: ReviewAssertion[] }) {
	return (
		<table className={clsx(tableStyles.table)}>
			<thead>
				<tr>
					<ColumnHeads columns={assertionColumns} />
				</tr>
			</thead>
			<tbody>
				{rows.map((row) => (
					<tr key={row.id}>
						<td className={clsx(tableStyles.cell)}>{row.personName}</td>
						<td className={clsx(tableStyles.cell)}>{row.relation}</td>
						<td className={clsx(tableStyles.cell)}>
							{row.parent === null ? row.topic : `${row.parent} / ${row.topic}`}
						</td>
						<td className={clsx(tableStyles.cell)}>
							<a
								className={clsx(styles.link)}
								href={row.link}
								target="_blank"
								rel="noreferrer"
							>
								{row.kind}
							</a>
						</td>
						<td className={clsx(tableStyles.cell)}>{row.author}</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}

function firstNames(names: readonly string[]): string {
	const unique = [...new Set(names)];
	return expertiseCopy.andMore(
		unique.slice(0, namesShown),
		Math.max(0, unique.length - namesShown),
	);
}

function Batches({
	batches,
	selection,
}: {
	batches: ReviewBatch[];
	selection: RowSelection;
}) {
	const verdicts = useBatchVerdicts();
	const [asking, setAsking] = useState(false);
	const count = selection.selected.length;
	const refused = (verdicts.data ?? []).flatMap((move) => move.refused);
	const decide = (verdict: BatchVerdict) => {
		const chosen = selection.selected;
		verdicts.mutate(
			chosen.map((batch) => ({ batch, verdict })),
			{ onSuccess: () => selection.drop(chosen) },
		);
	};
	return (
		<>
			<ReviewCard
				title={expertiseCopy.batches}
				empty={expertiseCopy.noBatches}
				columns={batchColumns}
				rows={batches.map((batch) => ({
					id: batch.batch,
					label: batch.batch,
					cells: batchCells(batch),
					detail: <BatchAssertions rows={batch.assertions} />,
				}))}
				selection={selection}
				deciding={verdicts.isPending}
				failures={[
					...(verdicts.error === null ? [] : [verdicts.error.message]),
					...(refused.length === 0
						? []
						: [expertiseCopy.refusedTopics(refused.map((row) => row.topic))]),
				]}
				actions={
					<>
						<Button
							id="expertise-release-batches"
							label={expertiseCopy.release(count)}
							tone="primary"
							disabled={verdicts.isPending}
							onClick={() => decide("release")}
						/>
						<Button
							id="expertise-discard-batches"
							label={expertiseCopy.discard(count)}
							tone="danger"
							disabled={verdicts.isPending}
							onClick={() => setAsking(true)}
						/>
					</>
				}
			/>
			<ConfirmDialog
				id="expertise-discard-dialog"
				open={asking}
				title={expertiseCopy.discardTitle(count)}
				body={expertiseCopy.discardBody}
				confirmLabel={expertiseCopy.discard(count)}
				onCancel={() => setAsking(false)}
				onConfirm={() => {
					setAsking(false);
					decide("discard");
				}}
			/>
		</>
	);
}

/** The merge proposals and the batches in review, each in a table whose selection takes one decision. */
export function ReviewView({ page }: { page: ExpertisePage }) {
	const [search, setSearch] = useState("");
	const wanted = search.trim().toLowerCase();
	const [turned, setTurned] = useState<ReadonlySet<string>>(new Set());
	const turn = (ids: readonly string[]) =>
		setTurned((current) => current.symmetricDifference(new Set(ids)));
	const shownMerges = page.merges
		.filter((merge) =>
			[merge.merged, merge.kept].some((topic) =>
				topic.toLowerCase().includes(wanted),
			),
		)
		.map((merge) => (turned.has(merge.id) ? turnedAround(merge) : merge));
	const merges = useRowSelection(shownMerges.map((merge) => merge.id));
	const batches = useRowSelection(page.batches.map((batch) => batch.batch));
	const selecting = merges.selected.length + batches.selected.length > 0;
	useShortcut(
		"clearReviewSelection",
		() => {
			merges.clear();
			batches.clear();
		},
		selecting,
	);
	useShortcut("selectAllReviewRows", () =>
		(batches.selected.length > 0 && merges.selected.length === 0
			? batches
			: merges
		).selectAll(),
	);
	const copied = useCopyRows(
		() =>
			[
				{
					columns: mergeColumns,
					rows: shownMerges
						.filter((merge) => merges.has(merge.id))
						.map(mergeCells),
				},
				{
					columns: batchColumns,
					rows: page.batches
						.filter((batch) => batches.has(batch.batch))
						.map(batchCells),
				},
			]
				.filter(({ rows }) => rows.length > 0)
				.map(({ columns, rows }) =>
					markdownTable(
						columns.map((column) => column.name),
						rows,
					),
				)
				.join("\n\n"),
		selecting,
	);
	return (
		<div className={clsx(styles.stack)}>
			<Merges
				merges={shownMerges}
				turned={turned}
				onTurn={turn}
				selection={merges}
				search={search}
				onSearch={setSearch}
			/>
			<Batches batches={page.batches} selection={batches} />
			{copied}
		</div>
	);
}
