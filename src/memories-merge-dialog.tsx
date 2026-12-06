import * as stylex from "@stylexjs/stylex";
import { useEffect, useState } from "react";

import { Button } from "./button.tsx";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import { control } from "./control-styles.ts";
import type { MemoryRow } from "./memories-page.ts";
import { styles } from "./memories-styles.ts";
import { memoriesCopy } from "./memories-terms.ts";
import { useMemorySynthesis } from "./queries-memories.ts";
import { space } from "./tokens.stylex.ts";
import { clsx } from "./ui.ts";

const dialogStyles = stylex.create({
	column: {
		display: "flex",
		flexDirection: "column",
		gap: space.sm,
	},
	inputRow: {
		display: "flex",
		alignItems: "flex-start",
		gap: space.xs,
	},
	field: {
		flexGrow: 1,
		minWidth: 0,
	},
	text: {
		width: "100%",
		height: "auto",
		padding: `${space.sm} ${space.md}`,
		lineHeight: 1.4,
		resize: "vertical",
		fieldSizing: "content",
	},
});

/** The text of the memory with the most votes for it; on a tie, the longest text. */
function prefill(rows: readonly MemoryRow[]): string {
	const best = [...rows].sort(
		(a, b) => b.votesFor - a.votesFor || b.text.length - a.text.length,
	)[0];
	return best?.text ?? "";
}

/** The merge dialog of the chosen `rows`. The parent mounts it only while it is open, so each opening starts from the rows. */
export function MergeDialog({
	id,
	repo,
	rows,
	onClose,
	onMerge,
}: {
	id: string;
	repo: string;
	rows: readonly MemoryRow[];
	onClose: () => void;
	onMerge: (memories: readonly string[], text: string) => void;
}) {
	const synthesis = useMemorySynthesis(repo);
	const [text, setText] = useState(() => prefill(rows));
	const [chosen, setChosen] = useState<readonly string[]>(() =>
		rows.map((row) => row.id),
	);

	useEffect(() => {
		if (
			synthesis.answer?.state !== "done" ||
			synthesis.answer.claims.length !== 1
		) {
			return;
		}
		const [only] = synthesis.answer.claims;
		if (only !== undefined) {
			setText(only.text);
		}
	}, [synthesis.answer]);

	const answer = synthesis.answer?.state === "done" ? synthesis.answer : null;
	const chosenRows = rows.filter((row) => chosen.includes(row.id));

	return (
		<ConfirmDialog
			id={id}
			open
			title={memoriesCopy.mergeTitle}
			body={memoriesCopy.mergeBody(chosen.length)}
			confirmLabel={memoriesCopy.merge(chosen.length)}
			confirmDisabled={
				text.trim() === "" || chosen.length < 2 || synthesis.running
			}
			onCancel={onClose}
			onConfirm={() => {
				onMerge(chosen, text);
				onClose();
			}}
		>
			<div className={clsx(dialogStyles.column)}>
				<p className={clsx(styles.kicker)}>{memoriesCopy.mergeChosen}</p>
				<ul className={clsx(styles.list)}>
					{chosenRows.map((row) => (
						<li key={row.id} className={clsx(styles.text)}>
							{row.text}
						</li>
					))}
				</ul>
				<label htmlFor={`${id}-text`}>{memoriesCopy.mergeText}</label>
				<div className={clsx(dialogStyles.inputRow)}>
					<div className={clsx(dialogStyles.field)}>
						<textarea
							id={`${id}-text`}
							rows={4}
							placeholder={memoriesCopy.mergePlaceholder}
							value={text}
							onChange={(event) => setText(event.target.value)}
							className={clsx(control.box, control.focus, dialogStyles.text)}
						/>
					</div>
					<Button
						icon="wand"
						name={memoriesCopy.synthesize}
						tooltip={memoriesCopy.synthesizeTip}
						disabled={synthesis.running || chosen.length < 2}
						onClick={() => synthesis.start(chosen)}
					/>
				</div>
				{synthesis.running ? <p>{memoriesCopy.synthesizing}</p> : null}
				{synthesis.error !== null ? (
					<p className={clsx(styles.warn)}>{synthesis.error}</p>
				) : null}
				{answer !== null && answer.claims.length > 1 ? (
					<>
						<p>{memoriesCopy.claimsFound(answer.claims.length)}</p>
						{answer.claims.map((claim) => (
							<div
								key={claim.memories.join(",")}
								className={clsx(dialogStyles.column)}
							>
								<p className={clsx(styles.text)}>{claim.text}</p>
								{claim.memories.length < 2 ? null : (
									<Button
										label={memoriesCopy.claimChoice(claim.memories.length)}
										onClick={() => {
											setText(claim.text);
											setChosen(claim.memories);
										}}
									/>
								)}
							</div>
						))}
					</>
				) : null}
			</div>
		</ConfirmDialog>
	);
}
