import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useRef, useState } from "react";

import { Button } from "./button.tsx";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { markdownTable, useCopyRows } from "./copy-rows.ts";
import { Dropdown, type DropdownChoice } from "./dropdown.tsx";
import { useHint } from "./hint.tsx";
import { Card, MemoryList, type Picked, Source } from "./memories-cards.tsx";
import { MergeDialog } from "./memories-merge-dialog.tsx";
import { SuggestedMerges } from "./memories-merges.tsx";
import {
	memoriesPageSize,
	type MemoryRepo,
	type MemoryRow,
} from "./memories-page.ts";
import { styles } from "./memories-styles.ts";
import { memoriesCopy } from "./memories-terms.ts";
import { memoryKinds, type MemoryTab, memoryTabs } from "./memories-view.ts";
import { Pager } from "./pager.tsx";
import {
	type MemoryBulkAction,
	useEveryMemory,
	useMemoryBulk,
	useMemoryMerge,
} from "./queries-memories.ts";
import { pageQuery } from "./queries-page.ts";
import {
	pressWithoutFocus,
	rowsBetween,
	type SelectMode,
} from "./row-selection.ts";
import { SelectionBar } from "./selection-controls.tsx";
import { useShortcut } from "./shortcuts.ts";
import { selectionCopy } from "./terms.ts";
import { TextInput } from "./text-input.tsx";
import { colours, measure, radius, space, type } from "./tokens.stylex.ts";
import { clsx } from "./ui.ts";

const repoStyles = stylex.create({
	tabs: {
		display: "flex",
		flexWrap: "wrap",
		gap: space.twoXs,
		marginBottom: space.md,
		borderBottomWidth: measure.hairline,
		borderBottomStyle: "solid",
		borderBottomColor: colours.laneLine,
	},
	tab: {
		padding: `${space.xs} ${space.sm}`,
		borderWidth: 0,
		borderBottomWidth: measure.focus,
		borderBottomStyle: "solid",
		borderBottomColor: "transparent",
		backgroundColor: "transparent",
		color: colours.inkMuted,
		font: "inherit",
		fontSize: type.menu,
		cursor: "pointer",
	},
	tabOn: {
		borderBottomColor: colours.ink,
		color: colours.ink,
		fontWeight: type.weight,
	},
	toolbar: {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		gap: space.sm,
		marginBottom: space.md,
	},
	search: {
		flexGrow: 1,
	},
	barLine: {
		flexBasis: "100%",
		margin: 0,
	},
	softBar: {
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		gap: space.sm,
		marginTop: space.md,
		padding: `${space.xs} ${space.sm}`,
		borderRadius: radius.md,
		backgroundColor: colours.surface,
		color: colours.inkSoft,
		fontSize: type.small,
	},
});

const kindChoices: DropdownChoice[] = [
	{ id: "all", label: memoriesCopy.allKinds },
	...memoryKinds.map((item) => ({ id: item, label: item })),
];

function SelectionActions({
	repo,
	rows,
	merge,
	bulk,
	onMerged,
	onApplied,
}: {
	repo: string;
	rows: readonly MemoryRow[];
	merge: ReturnType<typeof useMemoryMerge>;
	bulk: ReturnType<typeof useMemoryBulk>;
	onMerged: (id: string) => void;
	onApplied: (ids: readonly string[]) => void;
}) {
	const [dialog, setDialog] = useState<"merge" | "suppress" | "restore" | null>(
		null,
	);
	const ids = rows.map((row) => row.id);
	const inSearch = rows
		.filter((row) => row.state !== "superseded" && row.state !== "suppressed")
		.map((row) => row.id);
	const suppressed = rows
		.filter((row) => row.state === "suppressed")
		.map((row) => row.id);
	const notMergeable = rows.filter(
		(row) => row.kind !== "lesson" || !inSearch.includes(row.id),
	).length;
	const busy = merge.isPending || bulk.isPending;
	const apply = (targets: readonly string[], action: MemoryBulkAction) =>
		bulk.mutate(
			{ ids: targets, action },
			{
				onSuccess: ({ failed }) =>
					onApplied(ids.filter((id) => !failed.includes(id))),
			},
		);
	const closeDialog = () => setDialog(null);
	const dialogId = `memory-selection-dialog-${repo.replaceAll("/", "-")}`;
	return (
		<>
			<div className={clsx(styles.actions)}>
				<Button
					label={memoriesCopy.voteFor}
					tooltip={memoriesCopy.bulkVoteForTip}
					disabled={busy}
					onClick={() => apply(ids, { kind: "vote", stance: "for" })}
				/>
				<Button
					label={memoriesCopy.voteAgainst}
					tooltip={memoriesCopy.bulkVoteAgainstTip}
					disabled={busy}
					onClick={() => apply(ids, { kind: "vote", stance: "against" })}
				/>
				{inSearch.length > 0 ? (
					<Button
						label={memoriesCopy.bulkSuppress(inSearch.length)}
						tooltip={memoriesCopy.bulkSuppressTip}
						disabled={busy}
						onClick={() => setDialog("suppress")}
					/>
				) : null}
				{suppressed.length > 0 ? (
					<Button
						label={memoriesCopy.bulkRestore(suppressed.length)}
						tooltip={memoriesCopy.bulkRestoreTip}
						disabled={busy}
						onClick={() => setDialog("restore")}
					/>
				) : null}
				<Button
					label={memoriesCopy.merge(ids.length)}
					tooltip={memoriesCopy.mergeTip}
					disabled={busy || notMergeable > 0}
					onClick={() => setDialog("merge")}
				/>
			</div>
			{notMergeable > 0 ? (
				<p className={clsx(repoStyles.barLine)}>
					{memoriesCopy.notMergeable(notMergeable, ids.length)}
				</p>
			) : null}
			{merge.isPending ? (
				<p role="status" className={clsx(repoStyles.barLine)}>
					{memoriesCopy.merging}
				</p>
			) : null}
			{dialog === "merge" ? (
				<MergeDialog
					id={`${dialogId}-merge`}
					repo={repo}
					rows={rows}
					onClose={closeDialog}
					onMerge={(memories, text) =>
						merge.mutate(
							{ memories: [...memories], text },
							{
								onSuccess: (answer) => {
									onApplied(ids);
									if (answer.memory !== null) {
										onMerged(answer.memory.id);
									}
								},
							},
						)
					}
				/>
			) : null}
			<ConfirmDialog
				id={`${dialogId}-suppress`}
				open={dialog === "suppress"}
				title={memoriesCopy.bulkSuppressTitle(inSearch.length)}
				body={memoriesCopy.bulkSuppressBody}
				confirmLabel={memoriesCopy.bulkSuppress(inSearch.length)}
				onCancel={closeDialog}
				onConfirm={() => {
					apply(inSearch, { kind: "correct", correction: "suppress" });
					closeDialog();
				}}
			/>
			<ConfirmDialog
				id={`${dialogId}-restore`}
				open={dialog === "restore"}
				title={memoriesCopy.bulkRestoreTitle(suppressed.length)}
				body={memoriesCopy.bulkRestoreBody}
				confirmLabel={memoriesCopy.bulkRestore(suppressed.length)}
				onCancel={closeDialog}
				onConfirm={() => {
					apply(suppressed, { kind: "correct", correction: "restore" });
					closeDialog();
				}}
			/>
		</>
	);
}

/** The size of the selection, the actions on two or more memories, and the failure of the last action while the selection still holds a memory that it missed. */
function MemorySelectionBar({
	repo,
	rows,
	onClear,
	onMerged,
	onApplied,
}: {
	repo: string;
	rows: readonly MemoryRow[];
	onClear: () => void;
	onMerged: (id: string) => void;
	onApplied: (ids: readonly string[]) => void;
}) {
	const merge = useMemoryMerge(repo);
	const bulk = useMemoryBulk(repo);
	const copied = useCopyRows(
		() =>
			markdownTable(
				memoriesCopy.copyColumns,
				rows.map((row) => [
					row.id,
					row.kind,
					row.state,
					memoriesCopy.votes(row.votesFor, row.votesAgainst),
					row.text,
				]),
			),
		rows.length > 0,
	);
	const holds = (ids: readonly string[] | undefined) =>
		rows.some((row) => ids?.includes(row.id) === true);
	const failures = (
		<>
			{merge.isError && holds(merge.variables.memories) ? (
				<p className={clsx(styles.warn, repoStyles.barLine)}>
					{merge.error.message}
				</p>
			) : null}
			{bulk.data !== undefined && holds(bulk.data.failed) ? (
				<p className={clsx(styles.warn, repoStyles.barLine)}>
					{memoriesCopy.bulkFailed(bulk.data.failed.length, bulk.data.total)}
				</p>
			) : null}
		</>
	);
	return (
		<>
			{rows.length === 1 ? (
				<div className={clsx(repoStyles.softBar)}>
					<span>{selectionCopy.selected(1)}</span>
					<span>{memoriesCopy.addMore}</span>
					<Button label={selectionCopy.clear} tone="quiet" onClick={onClear} />
				</div>
			) : null}
			{rows.length >= 2 ? (
				<SelectionBar count={rows.length} onClear={onClear}>
					<SelectionActions
						repo={repo}
						rows={rows}
						merge={merge}
						bulk={bulk}
						onMerged={onMerged}
						onApplied={onApplied}
					/>
					{failures}
				</SelectionBar>
			) : (
				failures
			)}
			{copied}
		</>
	);
}

function StateTab({
	item,
	count,
	on,
	onPick,
}: {
	item: MemoryTab;
	count: number | null;
	on: boolean;
	onPick: () => void;
}) {
	const hint = useHint(memoriesCopy.tabTips[item]);
	const name = memoriesCopy.tabs[item];
	return (
		<>
			<button
				type="button"
				role="tab"
				aria-selected={on}
				className={clsx(repoStyles.tab, on && repoStyles.tabOn)}
				onClick={onPick}
				{...hint.trigger}
			>
				{count === null ? name : `${name} ${count}`}
			</button>
			{hint.bubble}
		</>
	);
}

export function RepoMemories({
	repo,
	tab,
	onTab,
	picked,
	onPick,
	selected,
	onSelect,
	onClear,
	onMerged,
	onApplied,
}: {
	repo: MemoryRepo;
	tab: MemoryTab;
	onTab: (tab: MemoryTab) => void;
	picked: Picked | null;
	onPick: (picked: Picked) => void;
	selected: readonly string[];
	onSelect: (ids: readonly string[], mode: "toggle" | "add") => void;
	onClear: () => void;
	onMerged: (id: string) => void;
	/** Takes the memories that an action applied to out of the selection. */
	onApplied: (ids: readonly string[]) => void;
}) {
	const [query, setQuery] = useState("");
	const [kind, setKind] = useState("all");
	const [paging, setPaging] = useState({ page: 0, key: "" });
	const anchor = useRef<string | null>(null);
	// A selection keeps its memories when the list moves to another page.
	const seen = useRef(new Map<string, MemoryRow>());

	const showMerges = tab === "merges";
	const review = useQuery(pageQuery.memoryReview(repo.repo));
	const text = useDeferredValue(query.trim());
	const key = `${repo.repo}|${tab}|${text}|${kind}`;
	const page = paging.key === key ? paging.page : 0;
	const filters = {
		...(tab === "all" || showMerges ? {} : { state: tab }),
		...(kind === "all" ? {} : { kind }),
		...(text === "" ? {} : { text }),
	};
	const list = useQuery({
		...pageQuery.memoryList(repo.repo, { ...filters, page }),
		enabled: !showMerges,
	});
	const rows = list.data?.rows ?? [];
	for (const row of rows) {
		seen.current.set(row.id, row);
	}
	const counts = list.data?.counts ?? repo.counts;
	const pages = Math.ceil((list.data?.total ?? 0) / memoriesPageSize);
	const countOf = (item: MemoryTab): number | null =>
		item === "merges"
			? review.data?.state === "done"
				? review.data.groups.length
				: null
			: item === "all"
				? Object.values(counts).reduce((sum, count) => sum + count, 0)
				: (counts[item] ?? 0);

	const every = useEveryMemory(repo.repo);
	const shownKey = useRef(key);
	shownKey.current = key;
	const total = list.data?.total ?? 0;
	const canSelectAll =
		!showMerges && total > 0 && !list.isPlaceholderData && !every.isPending;
	const selectAll = () =>
		every.mutate(filters, {
			onSuccess: (found) => {
				if (shownKey.current !== key) return;
				for (const row of found) {
					seen.current.set(row.id, row);
				}
				onSelect(
					found.map((row) => row.id),
					"add",
				);
			},
		});
	useShortcut("selectAllMemories", selectAll, canSelectAll);

	const pick = (next: Picked) => {
		anchor.current = next.id;
		onPick(next);
	};

	const select = (id: string, mode: SelectMode) => {
		if (mode === "toggle") {
			anchor.current = id;
			onSelect([id], "toggle");
			return;
		}
		const ids = rows.map((row) => row.id);
		onSelect(rowsBetween(ids, anchor.current, id), "add");
		anchor.current = id;
	};

	const notice =
		(list.data?.notServed ?? repo.notServed)
			? memoriesCopy.notServed(repo.factory)
			: (list.data?.unreachable ?? repo.unreachable)
				? memoriesCopy.unreachable(repo.factory)
				: repo.total === 0
					? memoriesCopy.noMemories
					: null;

	return (
		<Card
			title={repo.repo}
			head={<Source>{memoriesCopy.sources.review}</Source>}
		>
			{notice !== null ? (
				<p className={clsx(styles.empty)}>{notice}</p>
			) : (
				<>
					<div className={clsx(repoStyles.tabs)} role="tablist">
						{memoryTabs.map((item) => (
							<StateTab
								key={item}
								item={item}
								count={countOf(item)}
								on={item === tab}
								onPick={() => onTab(item)}
							/>
						))}
					</div>
					{showMerges ? null : (
						<div className={clsx(repoStyles.toolbar)}>
							<TextInput
								type="search"
								icon="search"
								aria-label={memoriesCopy.search}
								placeholder={memoriesCopy.search}
								value={query}
								width={repoStyles.search}
								onChange={(event) => setQuery(event.target.value)}
							/>
							<Dropdown
								id="memories-kind"
								label={memoriesCopy.allKinds}
								value={kind}
								choices={kindChoices}
								onChange={setKind}
								steadyWidth
							/>
							<Button
								id="memories-select-all"
								label={selectionCopy.selectAll(total)}
								tooltip={memoriesCopy.selectAllTip}
								disabled={!canSelectAll}
								onMouseDown={pressWithoutFocus}
								onClick={selectAll}
							/>
						</div>
					)}
					{every.isError ? (
						<p className={clsx(styles.warn)}>{every.error.message}</p>
					) : null}
					{showMerges ? (
						<SuggestedMerges
							repo={repo.repo}
							picked={picked}
							selected={selected}
							onPick={pick}
							onSelect={select}
							onSelectGroup={(ids) => onSelect(ids, "add")}
							onRows={(shown) => {
								for (const row of shown) {
									seen.current.set(row.id, row);
								}
							}}
						/>
					) : list.data === undefined ? null : rows.length === 0 ? (
						<p className={clsx(styles.empty)}>{memoriesCopy.noMatch}</p>
					) : (
						<>
							<MemoryList
								rows={rows}
								repo={repo.repo}
								picked={picked}
								selected={selected}
								onPick={pick}
								onSelect={select}
								blank={pages > 1 ? memoriesPageSize - rows.length : 0}
							/>
							<Pager
								list={memoriesCopy.tabs[tab]}
								page={page}
								pages={pages}
								onPage={(next) => setPaging({ page: next, key })}
							/>
						</>
					)}
					<MemorySelectionBar
						key={repo.repo}
						repo={repo.repo}
						rows={selected.flatMap((id) => {
							const row = seen.current.get(id);
							return row === undefined ? [] : [row];
						})}
						onClear={onClear}
						onMerged={onMerged}
						onApplied={onApplied}
					/>
				</>
			)}
		</Card>
	);
}
