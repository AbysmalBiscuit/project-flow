import { useState } from "react";

import { Button } from "./button.tsx";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import type {
	BatchVerdict,
	ExpertisePage,
	MergeProposal,
	ReviewBatch,
} from "./expertise-page.ts";
import { styles } from "./expertise-styles.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { Card, Pill, Source } from "./memories-cards.tsx";
import { runTime } from "./panel-sections.tsx";
import { useBatchVerdicts, useMergeDecision } from "./queries-expertise.ts";
import { clsx } from "./ui.ts";

const batchColumns = ["Person", "Relation", "Topic", "Evidence", "Author"];

function BatchCard({
	batch,
	busy,
	onVerdict,
}: {
	batch: ReviewBatch;
	busy: boolean;
	onVerdict: (verdict: BatchVerdict) => void;
}) {
	const [asking, setAsking] = useState(false);
	return (
		<Card
			title={expertiseCopy.batch(batch.assertions.length)}
			head={
				<Source>{`${batch.batch.slice(0, 12)}, ${runTime(batch.createdAt)}`}</Source>
			}
		>
			<table className={clsx(styles.table)}>
				<thead>
					<tr>
						{batchColumns.map((name) => (
							<th key={name} className={clsx(styles.cell, styles.head)}>
								{name}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{batch.assertions.map((row) => (
						<tr key={row.id}>
							<td className={clsx(styles.cell)}>{row.personName}</td>
							<td className={clsx(styles.cell)}>{row.relation}</td>
							<td className={clsx(styles.cell)}>
								{row.parent === null
									? row.topic
									: `${row.parent} / ${row.topic}`}
							</td>
							<td className={clsx(styles.cell)}>
								<a
									className={clsx(styles.link)}
									href={row.link}
									target="_blank"
									rel="noreferrer"
								>
									{row.kind}
								</a>
							</td>
							<td className={clsx(styles.cell)}>{row.author}</td>
						</tr>
					))}
				</tbody>
			</table>
			<div className={clsx(styles.cardActions)}>
				<Button
					label={expertiseCopy.release}
					tone="primary"
					disabled={busy}
					onClick={() => onVerdict("release")}
				/>
				<Button
					label={expertiseCopy.discard}
					tone="danger"
					disabled={busy}
					onClick={() => setAsking(true)}
				/>
			</div>
			<ConfirmDialog
				id={`expertise-discard-${batch.batch}`}
				open={asking}
				title={expertiseCopy.discardTitle}
				body={expertiseCopy.discardBody}
				confirmLabel={expertiseCopy.discard}
				onCancel={() => setAsking(false)}
				onConfirm={() => {
					setAsking(false);
					onVerdict("discard");
				}}
			/>
		</Card>
	);
}

function MergeRow({ merge }: { merge: MergeProposal }) {
	const decision = useMergeDecision(merge.id);
	return (
		<li className={clsx(styles.item)}>
			<span className={clsx(styles.topic)}>{merge.merged}</span>
			<span className={clsx(styles.soft)}>{expertiseCopy.into}</span>
			<span className={clsx(styles.topic)}>{merge.kept}</span>
			<span className={clsx(styles.soft)}>
				{expertiseCopy.mergeCounts(
					merge.similarity,
					merge.mergedCount,
					merge.keptCount,
				)}
			</span>
			<span className={clsx(styles.right, styles.actions)}>
				<Button
					label={expertiseCopy.confirm}
					tone="primary"
					disabled={decision.isPending}
					onClick={() => decision.mutate("confirm")}
				/>
				<Button
					label={expertiseCopy.reject}
					disabled={decision.isPending}
					onClick={() => decision.mutate("reject")}
				/>
			</span>
			{decision.error === null ? null : (
				<p className={clsx(styles.warn)}>{decision.error.message}</p>
			)}
		</li>
	);
}

/** The batches in review, each with its own verdict buttons, and the buttons that decide every batch in one call. */
function Batches({ batches }: { batches: ReviewBatch[] }) {
	const verdicts = useBatchVerdicts();
	const [askingAll, setAskingAll] = useState(false);
	const decide = (ids: string[], verdict: BatchVerdict) =>
		verdicts.mutate(ids.map((batch) => ({ batch, verdict })));
	const every = batches.map((batch) => batch.batch);
	const refused = (verdicts.data ?? []).flatMap((move) => move.refused);
	return (
		<>
			<div className={clsx(styles.cardActions)}>
				<h2 className={clsx(styles.kicker)}>{expertiseCopy.batches}</h2>
				{batches.length > 1 ? (
					<>
						<Button
							id="expertise-release-all"
							label={expertiseCopy.releaseAll(batches.length)}
							tone="primary"
							disabled={verdicts.isPending}
							onClick={() => decide(every, "release")}
						/>
						<Button
							id="expertise-discard-all"
							label={expertiseCopy.discardAll(batches.length)}
							tone="danger"
							disabled={verdicts.isPending}
							onClick={() => setAskingAll(true)}
						/>
					</>
				) : null}
			</div>
			{verdicts.error === null ? null : (
				<p className={clsx(styles.warn)}>{verdicts.error.message}</p>
			)}
			{refused.length === 0 ? null : (
				<p className={clsx(styles.warn)}>
					{expertiseCopy.refusedTopics(refused.map((row) => row.topic))}
				</p>
			)}
			{batches.length === 0 ? (
				<p className={clsx(styles.note)}>{expertiseCopy.noBatches}</p>
			) : (
				batches.map((batch) => (
					<BatchCard
						key={batch.batch}
						batch={batch}
						busy={verdicts.isPending}
						onVerdict={(verdict) => decide([batch.batch], verdict)}
					/>
				))
			)}
			<ConfirmDialog
				id="expertise-discard-all-dialog"
				open={askingAll}
				title={expertiseCopy.discardAllTitle(batches.length)}
				body={expertiseCopy.discardBody}
				confirmLabel={expertiseCopy.discard}
				onCancel={() => setAskingAll(false)}
				onConfirm={() => {
					setAskingAll(false);
					decide(every, "discard");
				}}
			/>
		</>
	);
}

/** The merge proposals and the batches in review, each with the buttons that decide it. */
export function ReviewView({ page }: { page: ExpertisePage }) {
	return (
		<div className={clsx(styles.stack)}>
			<Card
				title={expertiseCopy.merges}
				head={<Pill>{String(page.merges.length)}</Pill>}
			>
				{page.merges.length === 0 ? (
					<p className={clsx(styles.note)}>{expertiseCopy.noMerges}</p>
				) : (
					<ul className={clsx(styles.list)}>
						{page.merges.map((merge) => (
							<MergeRow key={merge.id} merge={merge} />
						))}
					</ul>
				)}
			</Card>
			<Batches batches={page.batches} />
		</div>
	);
}
