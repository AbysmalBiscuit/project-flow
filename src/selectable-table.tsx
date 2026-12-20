import * as stylex from "@stylexjs/stylex";
import { Fragment, type ReactNode, useState } from "react";

import { Button } from "./button.tsx";
import { Hint } from "./hint.tsx";
import {
	pressWithoutFocus,
	type RowSelection,
	selectModeOf,
} from "./row-selection.ts";
import {
	SelectAllBox,
	SelectBox,
	SelectionBar,
} from "./selection-controls.tsx";
import { tableStyles } from "./table-styles.ts";
import { selectionCopy } from "./terms.ts";
import { colours, measure } from "./tokens.stylex.ts";
import { clsx } from "./ui.ts";

const styles = stylex.create({
	row: {
		position: "relative",
		backgroundColor: {
			default: null,
			":hover": colours.rowHover,
		},
	},
	rowOn: {
		backgroundColor: colours.rowHover,
	},
	// The button of a row covers the whole row, so these sit above it.
	above: {
		position: "relative",
		zIndex: 1,
	},
	narrow: {
		width: measure.control,
	},
	middle: {
		verticalAlign: "middle",
	},
	pick: {
		padding: 0,
		borderWidth: 0,
		backgroundColor: "transparent",
		color: colours.ink,
		font: "inherit",
		textAlign: "left",
		cursor: "pointer",
		outline: {
			default: "none",
			":focus-visible": `${measure.focus} solid ${colours.focus}`,
		},
		"::after": {
			content: "''",
			position: "absolute",
			inset: 0,
		},
	},
});

export type SelectableRow = {
	id: string;
	/** The accessible name of the checkbox. */
	label: string;
	/** One cell for each column. The first one is the content of the button that covers the row. */
	cells: readonly [string, ...string[]];
	/** Sits under the first cell. */
	note?: ReactNode;
	/** What the row shows under it once a person opens it. */
	detail?: ReactNode;
};

export type Column = {
	name: string;
	/** What the values of the column mean. The head shows it in a tooltip. */
	tip?: string;
};

/** The head cells of a table, one for each column. */
export function ColumnHeads({ columns }: { columns: readonly Column[] }) {
	return columns.map(({ name, tip }) => (
		<th key={name} className={clsx(tableStyles.cell, tableStyles.head)}>
			{tip === undefined ? name : <Hint tip={tip}>{name}</Hint>}
		</th>
	));
}

function Row({
	row,
	columns,
	selection,
	opened,
	onOpen,
}: {
	row: SelectableRow;
	columns: readonly Column[];
	selection: RowSelection;
	/** Null when no row of the table has a detail. */
	opened: boolean | null;
	onOpen: () => void;
}) {
	const on = selection.has(row.id);
	const [first, ...rest] = row.cells;
	return (
		<tr aria-selected={on} className={clsx(styles.row, on && styles.rowOn)}>
			<td className={clsx(tableStyles.cell, styles.middle)}>
				<span className={clsx(styles.above)}>
					<SelectBox
						label={row.label}
						checked={on}
						onSelect={(mode) => selection.pick(row.id, mode)}
					/>
				</span>
			</td>
			{opened === null ? null : (
				<td className={clsx(tableStyles.cell, styles.middle)}>
					<span className={clsx(styles.above)}>
						<Button
							icon={opened ? "chevron-down" : "chevron-right"}
							name={opened ? selectionCopy.close : selectionCopy.open}
							tone="quiet"
							aria-expanded={opened}
							onClick={onOpen}
						/>
					</span>
				</td>
			)}
			<td className={clsx(tableStyles.cell, styles.middle)}>
				<button
					type="button"
					aria-pressed={on}
					className={clsx(styles.pick)}
					onMouseDown={pressWithoutFocus}
					onClick={(event) => selection.pick(row.id, selectModeOf(event))}
				>
					{first}
				</button>
				{row.note}
			</td>
			{rest.map((cell, index) => (
				<td
					key={columns[index + 1]?.name}
					className={clsx(tableStyles.cell, styles.middle)}
				>
					{cell}
				</td>
			))}
		</tr>
	);
}

/**
 * A table whose rows a person selects, with the actions on the selection in a bar under it.
 * A click selects one row, Ctrl click adds or removes a row, and Shift click selects a range.
 */
export function SelectableTable({
	columns,
	rows,
	selection,
	actions,
}: {
	columns: readonly Column[];
	rows: readonly SelectableRow[];
	selection: RowSelection;
	/** The buttons that act on the selection. The bar shows them while a row is selected. */
	actions: ReactNode;
}) {
	const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
	const opens = rows.some((row) => row.detail !== undefined);
	const toggleOpen = (id: string) => {
		const next = new Set(opened);
		if (!next.delete(id)) {
			next.add(id);
		}
		setOpened(next);
	};
	const count = selection.selected.length;
	return (
		<>
			<table className={clsx(tableStyles.table)}>
				<thead>
					<tr>
						<th
							className={clsx(
								tableStyles.cell,
								tableStyles.head,
								styles.narrow,
							)}
						>
							<SelectAllBox
								selected={count}
								total={rows.length}
								onToggle={selection.toggleAll}
							/>
						</th>
						{opens ? (
							<th
								aria-label={selectionCopy.open}
								className={clsx(
									tableStyles.cell,
									tableStyles.head,
									styles.narrow,
								)}
							/>
						) : null}
						<ColumnHeads columns={columns} />
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => (
						<Fragment key={row.id}>
							<Row
								row={row}
								columns={columns}
								selection={selection}
								opened={opens ? opened.has(row.id) : null}
								onOpen={() => toggleOpen(row.id)}
							/>
							{row.detail !== undefined && opened.has(row.id) ? (
								<tr>
									<td
										colSpan={columns.length + 2}
										className={clsx(tableStyles.cell)}
									>
										{row.detail}
									</td>
								</tr>
							) : null}
						</Fragment>
					))}
				</tbody>
			</table>
			{count === 0 ? null : (
				<SelectionBar count={count} onClear={selection.clear}>
					{actions}
				</SelectionBar>
			)}
		</>
	);
}
