import { useState } from "react";

import { Button } from "./button.tsx";
import { ConfirmDialog } from "./confirm-dialog.tsx";
import type {
	ExpertisePage,
	MergeProposal,
	ReviewBatch,
} from "./expertise-page.ts";
import { styles } from "./expertise-styles.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { Card, Pill, Source } from "./memories-cards.tsx";
import { runTime } from "./panel-sections.tsx";
import { useBatchVerdict, useMergeDecision } from "./queries-expertise.ts";
import { clsx } from "./ui.ts";

const batchColumns = ["Person", "Relation", "Topic", "Evidence", "Author"];

function BatchCard({ batch }: { batch: ReviewBatch }) {
	const verdict = useBatchVerdict(batch.batch);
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
			{verdict.error === null ? null : (
				<p className={clsx(styles.warn)}>{verdict.error.message}</p>
			)}
			<div className={clsx(styles.cardActions)}>
				<Button
					label={expertiseCopy.release}
					tone="primary"
					disabled={verdict.isPending}
					onClick={() => verdict.mutate("release")}
				/>
				<Button
					label={expertiseCopy.discard}
					tone="danger"
					disabled={verdict.isPending}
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
					verdict.mutate("discard");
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
			<h2 className={clsx(styles.kicker)}>{expertiseCopy.batches}</h2>
			{page.batches.length === 0 ? (
				<p className={clsx(styles.note)}>{expertiseCopy.noBatches}</p>
			) : (
				page.batches.map((batch) => (
					<BatchCard key={batch.batch} batch={batch} />
				))
			)}
		</div>
	);
}
