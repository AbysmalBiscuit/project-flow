import { type MouseEvent, useRef, useState } from "react";

export type SelectMode = "toggle" | "range";

/** What a click on a row does to the selection: Shift selects a range, Ctrl or Cmd toggles the row, and null is a plain click. */
export function selectModeOf(
	event: Pick<MouseEvent, "shiftKey" | "ctrlKey" | "metaKey">,
): SelectMode | null {
	if (event.shiftKey) return "range";
	return event.ctrlKey || event.metaKey ? "toggle" : null;
}

/** Keeps a mouse press from selecting text and from taking the focus, since the next key press would draw a focus ring on the row. */
export function pressWithoutFocus(event: MouseEvent): void {
	event.preventDefault();
	// A text box that keeps the focus would also keep the Escape that clears the selection.
	if (document.activeElement instanceof HTMLElement) {
		document.activeElement.blur();
	}
}

/** The rows from `anchor` to `id` in the order of `rows`, or only `id` when the list does not show both. */
export function rowsBetween(
	rows: readonly string[],
	anchor: string | null,
	id: string,
): readonly string[] {
	const from = anchor === null ? -1 : rows.indexOf(anchor);
	const to = rows.indexOf(id);
	return from === -1 || to === -1
		? [id]
		: rows.slice(Math.min(from, to), Math.max(from, to) + 1);
}

/** The selection of a table that shows `rows`. `selected` holds only rows that the table shows, so an action never takes a hidden row. */
export function useRowSelection(rows: readonly string[]) {
	const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
	const anchor = useRef<string | null>(null);
	const selected = rows.filter((id) => chosen.has(id));
	const clear = () => setChosen(new Set());
	return {
		selected,
		has: (id: string) => chosen.has(id),
		/** A plain click selects only the row, and clears the selection when it holds only that row. */
		pick: (id: string, mode: SelectMode | null) => {
			const next = new Set(mode === null ? [] : selected);
			if (mode === "range") {
				for (const row of rowsBetween(rows, anchor.current, id)) next.add(row);
			} else if (
				mode === "toggle"
					? !next.delete(id)
					: !(selected.length === 1 && selected[0] === id)
			) {
				next.add(id);
			}
			anchor.current = id;
			setChosen(next);
		},
		toggleAll: () =>
			setChosen(new Set(selected.length === rows.length ? [] : rows)),
		selectAll: () => setChosen(new Set(rows)),
		clear,
		/** Takes the rows that an action applied to out of the selection. */
		drop: (ids: readonly string[]) =>
			setChosen((current) => {
				const next = new Set(current);
				for (const id of ids) next.delete(id);
				return next;
			}),
	};
}

export type RowSelection = ReturnType<typeof useRowSelection>;
