import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";

import { board } from "./board-styles.ts";
import { Button } from "./button.tsx";
import {
	pressWithoutFocus,
	type SelectMode,
	selectModeOf,
} from "./row-selection.ts";
import { selectionCopy } from "./terms.ts";
import { colours, radius, space, type } from "./tokens.stylex.ts";
import { clsx } from "./ui.ts";

const styles = stylex.create({
	check: {
		marginTop: space.twoXs,
	},
	bar: {
		position: "sticky",
		bottom: 0,
		zIndex: 2,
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

/** The checkbox of one row. A click toggles the row, and a Shift click selects the range up to it. */
export function SelectBox({
	label,
	checked,
	onSelect,
}: {
	label: string;
	checked: boolean;
	onSelect: (mode: SelectMode) => void;
}) {
	return (
		<input
			type="checkbox"
			className={clsx(board.check, styles.check)}
			aria-label={label}
			checked={checked}
			readOnly
			onMouseDown={pressWithoutFocus}
			onClick={(event) => onSelect(selectModeOf(event) ?? "toggle")}
		/>
	);
}

/** The checkbox of a table head, which selects every row or none. */
export function SelectAllBox({
	selected,
	total,
	onToggle,
}: {
	selected: number;
	total: number;
	onToggle: () => void;
}) {
	return (
		<input
			type="checkbox"
			className={clsx(board.check, styles.check)}
			aria-label={selectionCopy.all}
			ref={(node) => {
				if (node !== null) {
					node.indeterminate = selected > 0 && selected < total;
				}
			}}
			checked={total > 0 && selected === total}
			onMouseDown={pressWithoutFocus}
			onChange={onToggle}
		/>
	);
}

/** The bar under a list with the size of its selection and the actions on it. */
export function SelectionBar({
	count,
	onClear,
	children,
}: {
	count: number;
	onClear: () => void;
	children: ReactNode;
}) {
	return (
		<div className={clsx(styles.bar)}>
			<span>{selectionCopy.selected(count)}</span>
			<Button label={selectionCopy.clear} tone="quiet" onClick={onClear} />
			{children}
		</div>
	);
}
