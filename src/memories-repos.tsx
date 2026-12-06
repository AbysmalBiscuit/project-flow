import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useRef, useState } from "react";

import { Button } from "./button.tsx";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { Dropdown, type DropdownChoice } from "./dropdown.tsx";
import {
	Card,
	MemoryList,
	type Picked,
	type SelectMode,
	Source,
} from "./memories-cards.tsx";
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
	useMemoryBulk,
	useMemoryMerge,
} from "./queries-memories.ts";
import { pageQuery } from "./queries-page.ts";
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
	stickyBar: {
		position: "sticky",
		bottom: 0,
		display: "flex",
		flexWrap: "wrap",
		alignItems: "center",
		gap: space.sm,
		marginTop: space.md,
		padding: `${space.xs} ${space.sm}`,
		borderRadius: radius.md,
		backgroundColor: colours.chip,
		color: colours.chipInk,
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
	onMerged,
}: {
	repo: string;
	rows: readonly MemoryRow[];
	onMerged: (id: string) => void;
}) {
	const merge = useMemoryMerge(repo);
	const bulk = useMemoryBulk(repo);
	const [dialog, setDialog] = useState<"merge" | "suppress" | "restore" | null>(
		null,
	);
	const [text, setText] = useState("");
	const ids = rows.map((row) => row.id);
	const inSearch = rows
		.filter((row) => row.state !== "superseded" && row.state !== "suppressed")
		.map((row) => row.id);
	const suppressed = rows
		.filter((row) => row.state === "suppressed")
		.map((row) => row.id);
	const busy = merge.isPending || bulk.isPending;
	const apply = (targets: readonly string[], action: MemoryBulkAction) =>
		bulk.mutate({ ids: targets, action });
	const closeDialog = () => {
		setDialog(null);
		setText("");
	};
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
					disabled={busy}
					onClick={() => setDialog("merge")}
				/>
			</div>
			{merge.isError ? (
				<p className={clsx(styles.warn)}>{merge.error.message}</p>
			) : null}
			{bulk.isError ? (
				<p className={clsx(styles.warn)}>{bulk.error.message}</p>
			) : null}
			<ConfirmDialog
				id={`${dialogId}-merge`}
				open={dialog === "merge"}
				title={memoriesCopy.mergeTitle}
				body={memoriesCopy.mergeBody(ids.length)}
				confirmLabel={memoriesCopy.merge(ids.length)}
				confirmDisabled={text.trim() === ""}
				onCancel={closeDialog}
				onConfirm={() => {
					merge.mutate(
						{ memories: ids, text },
						{
							onSuccess: (answer) => {
								if (answer.memory !== null) {
									onMerged(answer.memory.id);
								}
							},
						},
					);
					closeDialog();
				}}
			>
				<TextInput
					aria-label={memoriesCopy.mergeText}
					value={text}
					onChange={(event) => setText(event.target.value)}
				/>
			</ConfirmDialog>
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
}) {
	const [query, setQuery] = useState("");
	const [kind, setKind] = useState("all");
	const [showMerges, setShowMerges] = useState(false);
	const [paging, setPaging] = useState({ page: 0, key: "" });
	const anchor = useRef<string | null>(null);
	// A selection keeps its memories when the list moves to another page.
	const seen = useRef(new Map<string, MemoryRow>());

	const text = useDeferredValue(query.trim());
	const key = `${repo.repo}|${tab}|${text}|${kind}`;
	const page = paging.key === key ? paging.page : 0;
	const list = useQuery(
		pageQuery.memoryList(repo.repo, {
			...(tab === "all" ? {} : { state: tab }),
			...(kind === "all" ? {} : { kind }),
			...(text === "" ? {} : { text }),
			page,
		}),
	);
	const rows = list.data?.rows ?? [];
	for (const row of rows) {
		seen.current.set(row.id, row);
	}
	const counts = list.data?.counts ?? repo.counts;
	const pages = Math.ceil((list.data?.total ?? 0) / memoriesPageSize);
	const countOf = (item: MemoryTab): number =>
		item === "all"
			? Object.values(counts).reduce((sum, count) => sum + count, 0)
			: (counts[item] ?? 0);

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
		const from = anchor.current === null ? -1 : ids.indexOf(anchor.current);
		const to = ids.indexOf(id);
		if (from === -1 || to === -1) {
			onSelect([id], "add");
		} else {
			onSelect(ids.slice(Math.min(from, to), Math.max(from, to) + 1), "add");
		}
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
					{showMerges ? null : (
						<div className={clsx(repoStyles.tabs)} role="tablist">
							{memoryTabs.map((item) => {
								const count = countOf(item);
								return (
									<button
										key={item}
										type="button"
										role="tab"
										aria-selected={item === tab}
										className={clsx(
											repoStyles.tab,
											item === tab && repoStyles.tabOn,
										)}
										onClick={() => onTab(item)}
									>
										{`${memoriesCopy.tabs[item]} ${count}`}
									</button>
								);
							})}
						</div>
					)}
					<div className={clsx(repoStyles.toolbar)}>
						{showMerges ? null : (
							<>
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
							</>
						)}
						<Button
							label={
								showMerges
									? memoriesCopy.allMemories
									: memoriesCopy.suggestedMerges
							}
							tooltip={memoriesCopy.suggestedMergesTip}
							tone="quiet"
							onClick={() => setShowMerges(!showMerges)}
						/>
					</div>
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
					{selected.length === 1 ? (
						<div className={clsx(repoStyles.softBar)}>
							<span>{memoriesCopy.selected(1)}</span>
							<span>{memoriesCopy.addMore}</span>
							<Button
								label={memoriesCopy.clear}
								tone="quiet"
								onClick={onClear}
							/>
						</div>
					) : null}
					{selected.length >= 2 ? (
						<div className={clsx(repoStyles.stickyBar)}>
							<span>{memoriesCopy.selected(selected.length)}</span>
							<Button
								label={memoriesCopy.clear}
								tone="quiet"
								onClick={onClear}
							/>
							<SelectionActions
								repo={repo.repo}
								rows={selected.flatMap((id) => {
									const row = seen.current.get(id);
									return row === undefined ? [] : [row];
								})}
								onMerged={onMerged}
							/>
						</div>
					) : null}
				</>
			)}
		</Card>
	);
}
