import { type ReactNode, useEffect, useRef } from "react";

import { useClipboard } from "./copy-text.tsx";
import { isTextBox } from "./focus.ts";

const cellText = (text: string): string =>
	text
		.trim()
		.replaceAll("\\", "\\\\")
		.replaceAll("|", "\\|")
		.replaceAll(/\r?\n/g, "<br>");

const line = (cells: readonly string[]): string =>
	`| ${cells.map(cellText).join(" | ")} |`;

/** A Markdown table with one head for each column. */
export function markdownTable(
	heads: readonly string[],
	rows: readonly (readonly string[])[],
): string {
	return [line(heads), line(heads.map(() => "---")), ...rows.map(line)].join(
		"\n",
	);
}

/** Copies `text` on Ctrl+C while `enabled`, and gives the toast to render. Text that a person marked in the page or in a text box keeps the copy of the browser. */
export function useCopyRows(text: () => string, enabled: boolean): ReactNode {
	const clipboard = useClipboard();
	const copyRef = useRef(() => {});
	copyRef.current = () => clipboard.write(text());
	useEffect(() => {
		if (!enabled) return;
		const onCopy = (event: ClipboardEvent) => {
			if (isTextBox(event.target) || getSelection()?.type === "Range") return;
			event.preventDefault();
			copyRef.current();
		};
		window.addEventListener("copy", onCopy);
		return () => window.removeEventListener("copy", onCopy);
	}, [enabled]);
	return clipboard.toast;
}
