import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { Button } from "./button.tsx";
import {
	assertionRelation,
	type ExpertAssertion,
	type ExpertisePage,
	type ExpertTopic,
} from "./expertise-page.ts";
import { styles } from "./expertise-styles.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { Hint } from "./hint.tsx";
import { Card, Pill } from "./memories-cards.tsx";
import { useCorrection, useWithdrawal } from "./queries-expertise.ts";
import { type ExpertiseSubject, pageQuery } from "./queries-page.ts";
import { Select } from "./select.tsx";
import { TextInput } from "./text-input.tsx";
import { clsx } from "./ui.ts";

/** A picked node: a person id, or a topic name. */
export type Picked = { kind: "person" | "topic"; id: string } | null;

/** The picked nodes, in pick order. The detail shows the last one. */
export type Picks = readonly NonNullable<Picked>[];

/** How many rows a card list shows before its Show all button. */
const shortList = 12;

const relations = assertionRelation.options;

type Relation = (typeof relations)[number];

const isRelation = (value: string): value is Relation =>
	relations.some((relation) => relation === value);

function Evidence({ row }: { row: ExpertAssertion }) {
	const label = `${row.kind}, ${row.at.slice(0, 10)}`;
	return row.link.startsWith("http") ? (
		<a
			className={clsx(styles.link)}
			href={row.link}
			target="_blank"
			rel="noreferrer"
		>
			{label}
		</a>
	) : (
		<span className={clsx(styles.soft)}>{label}</span>
	);
}

/** The live assertions of one person on one topic. */
type AssertionGroup = {
	person: string;
	personName: string;
	topic: string;
	score: number;
	pinned: boolean;
	notInvolved: boolean;
	relations: string[];
	/** The relation that a confirm pins: the relation of the best assertion that is not `not_involved`. */
	strongest: Relation | null;
	rows: ExpertAssertion[];
};

function assertionGroups(rows: readonly ExpertAssertion[]): AssertionGroup[] {
	const groups = new Map<string, AssertionGroup>();
	for (const row of rows) {
		const key = JSON.stringify([row.person, row.topic]);
		const group = groups.get(key) ?? {
			person: row.person,
			personName: row.personName,
			topic: row.topic,
			score: 0,
			pinned: false,
			notInvolved: false,
			relations: [],
			strongest: null,
			rows: [],
		};
		const involved = row.relation !== "not_involved";
		group.rows.push(row);
		group.notInvolved ||= !involved && row.pinned;
		group.pinned ||= involved && row.pinned;
		if (involved) {
			group.score += row.score;
		}
		if (!group.relations.includes(row.relation)) {
			group.relations.push(row.relation);
		}
		if (involved && group.strongest === null && isRelation(row.relation)) {
			group.strongest = row.relation;
		}
		groups.set(key, group);
	}
	return [...groups.values()]
		.map((group) => (group.notInvolved ? { ...group, score: 0 } : group))
		.sort((left, right) => right.score - left.score);
}

/** One person on one topic, with the buttons that pin it or pin the person as not involved, and its evidence on demand. */
function GroupRow({
	group,
	subject,
	canWrite,
	onPick,
}: {
	group: AssertionGroup;
	subject: ExpertiseSubject;
	canWrite: boolean;
	onPick: (picked: Picked) => void;
}) {
	const [open, setOpen] = useState(false);
	const correction = useCorrection();
	const withdrawal = useWithdrawal();
	const busy = correction.isPending || withdrawal.isPending;
	const error = correction.error ?? withdrawal.error;
	const { strongest } = group;
	return (
		<li
			className={clsx(styles.item)}
			data-expertise-group={`${group.person}:${group.topic}`}
		>
			{subject.kind === "person" ? (
				<button
					type="button"
					className={clsx(styles.pick)}
					onClick={() => onPick({ kind: "topic", id: group.topic })}
				>
					{group.topic}
				</button>
			) : (
				<button
					type="button"
					className={clsx(styles.pick)}
					onClick={() => onPick({ kind: "person", id: group.person })}
				>
					{group.personName}
				</button>
			)}
			<span className={clsx(styles.soft)}>{group.relations.join(", ")}</span>
			{group.notInvolved ? <Pill>{expertiseCopy.notInvolved}</Pill> : null}
			{group.pinned ? <Pill>{expertiseCopy.pinned}</Pill> : null}
			<span className={clsx(styles.right)}>{group.score.toFixed(2)}</span>
			<span className={clsx(styles.evidenceLine)}>
				<Button
					label={expertiseCopy.evidenceCount(group.rows.length)}
					tone="quiet"
					pressed={open}
					onClick={() => setOpen(!open)}
				/>
				{canWrite ? (
					<span className={clsx(styles.rowActions)}>
						{group.pinned || strongest === null ? null : (
							<Button
								label={expertiseCopy.confirmAssertion}
								tooltip={expertiseCopy.confirmHint(strongest)}
								tone="quiet"
								disabled={busy}
								onClick={() =>
									correction.mutate({
										person: group.person,
										relation: strongest,
										topic: group.topic,
									})
								}
							/>
						)}
						{group.notInvolved ? null : (
							<Button
								label={expertiseCopy.notInvolved}
								tooltip={expertiseCopy.notInvolvedHint}
								tone="quiet"
								disabled={busy}
								onClick={() =>
									correction.mutate({
										person: group.person,
										relation: "not_involved",
										topic: group.topic,
									})
								}
							/>
						)}
					</span>
				) : null}
			</span>
			{open ? (
				<ul className={clsx(styles.list, styles.evidenceList)}>
					{group.rows.map((row) => (
						<li
							key={row.id}
							className={clsx(styles.item)}
							data-assertion={row.id}
						>
							<Evidence row={row} />
							<span className={clsx(styles.soft)}>
								{`${row.relation}, ${row.author}`}
							</span>
							{row.pinned ? <Pill>{expertiseCopy.pinned}</Pill> : null}
							<span className={clsx(styles.rowActions)}>
								<span className={clsx(styles.soft)}>
									{row.score.toFixed(2)}
								</span>
								{canWrite ? (
									<Button
										label={expertiseCopy.withdraw}
										tooltip={expertiseCopy.withdrawHint}
										tone="quiet"
										disabled={busy}
										onClick={() => withdrawal.mutate(row.id)}
									/>
								) : null}
							</span>
						</li>
					))}
				</ul>
			) : null}
			{error === null ? null : (
				<p className={clsx(styles.warn)}>{error.message}</p>
			)}
		</li>
	);
}

/** The live assertions of a person or a topic, one row for each person on each topic, best first. */
function AssertionList({
	page,
	subject,
	onPick,
}: {
	page: ExpertisePage;
	subject: ExpertiseSubject;
	onPick: (picked: Picked) => void;
}) {
	const [all, setAll] = useState(false);
	const read = useQuery(pageQuery.expertiseAssertions(subject));
	const groups = assertionGroups(read.data?.assertions ?? []);
	const shown = all ? groups : groups.slice(0, shortList);
	const title =
		subject.kind === "person" ? expertiseCopy.knows : expertiseCopy.people;
	return (
		<>
			<h3 className={clsx(styles.kicker)}>{`${title} (${groups.length})`}</h3>
			{page.author === null ? (
				<p className={clsx(styles.note)}>{expertiseCopy.noAuthor}</p>
			) : null}
			{read.isPending ? null : groups.length === 0 ? (
				<p className={clsx(styles.note)}>{expertiseCopy.noAssertions}</p>
			) : (
				<ul className={clsx(styles.list)}>
					{shown.map((group) => (
						<GroupRow
							key={`${group.person}:${group.topic}`}
							group={group}
							subject={subject}
							canWrite={page.author !== null}
							onPick={onPick}
						/>
					))}
				</ul>
			)}
			{groups.length > shortList ? (
				<Button
					label={
						all ? expertiseCopy.showFewer : expertiseCopy.showAll(groups.length)
					}
					tone="quiet"
					onClick={() => setAll(!all)}
				/>
			) : null}
		</>
	);
}

/** A form that pins how the person relates to a topic, for a topic that no assertion names yet. */
function CorrectionForm({
	page,
	personId,
}: {
	page: ExpertisePage;
	personId: string;
}) {
	const [relation, setRelation] = useState<Relation>("works_on");
	const [topic, setTopic] = useState("");
	const correction = useCorrection();
	const listId = `expertise-topics-${personId}`;
	const send = () => {
		const name = topic.trim();
		if (name === "") {
			return;
		}
		correction.mutate(
			{ person: personId, relation, topic: name },
			{ onSuccess: () => setTopic("") },
		);
	};
	return (
		<>
			<h3 className={clsx(styles.kicker)}>{expertiseCopy.addAssertion}</h3>
			<div className={clsx(styles.tools)}>
				<Select
					aria-label={expertiseCopy.relation}
					value={relation}
					options={relations.map((value) => ({ value, label: value }))}
					onChange={setRelation}
				/>
				<TextInput
					id={`expertise-topic-${personId}`}
					aria-label={expertiseCopy.topic}
					placeholder={expertiseCopy.topic}
					list={listId}
					value={topic}
					onChange={(event) => setTopic(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === "Enter") {
							event.preventDefault();
							send();
						}
					}}
				/>
				<datalist id={listId}>
					{page.topics.map((item) => (
						// eslint-disable-next-line jsx-a11y/control-has-associated-label -- the value is the label of a datalist option
						<option key={item.name} value={item.name} />
					))}
				</datalist>
				<Button
					label={expertiseCopy.pin}
					tone="primary"
					disabled={correction.isPending || topic.trim() === ""}
					onClick={send}
				/>
			</div>
			{correction.error === null ? null : (
				<p className={clsx(styles.warn)}>{correction.error.message}</p>
			)}
		</>
	);
}

export function PersonCard({
	page,
	personId,
	onPick,
}: {
	page: ExpertisePage;
	personId: string;
	onPick: (picked: Picked) => void;
}) {
	const person = page.people.find((item) => item.id === personId);
	if (person === undefined) {
		return null;
	}
	const names = new Map(page.people.map((item) => [item.id, item.name]));
	const partners = page.personLinks
		.filter((link) => link.first === personId || link.second === personId)
		.slice(0, shortList);
	return (
		<Card
			title={person.name}
			head={
				<>
					{person.left ? <Pill>{expertiseCopy.left}</Pill> : null}
					{person.teams.map((team) => (
						<Pill key={team}>{team}</Pill>
					))}
					{person.role === null ? null : <Pill>{person.role}</Pill>}
				</>
			}
		>
			<p className={clsx(styles.soft)}>
				<Hint tip={expertiseCopy.scoreTip}>
					{expertiseCopy.score(person.score)}
				</Hint>
			</p>
			<AssertionList
				page={page}
				subject={{ kind: "person", id: personId }}
				onPick={onPick}
			/>
			{page.author === null ? null : (
				<CorrectionForm page={page} personId={personId} />
			)}
			<h3 className={clsx(styles.kicker)}>
				<Hint tip={expertiseCopy.worksWithTip}>{expertiseCopy.worksWith}</Hint>
			</h3>
			{partners.length === 0 ? (
				<p className={clsx(styles.note)}>{expertiseCopy.noLinks}</p>
			) : (
				<ul className={clsx(styles.list)}>
					{partners.map((link) => {
						const other = link.first === personId ? link.second : link.first;
						return (
							<li key={other} className={clsx(styles.item)}>
								<button
									type="button"
									className={clsx(styles.pick)}
									onClick={() => onPick({ kind: "person", id: other })}
								>
									{names.get(other) ?? other}
								</button>
								<span className={clsx(styles.soft)}>
									{expertiseCopy.interactions(link.interactions, link.threads)}
								</span>
								<span className={clsx(styles.right)}>
									{link.score.toFixed(2)}
								</span>
							</li>
						);
					})}
				</ul>
			)}
		</Card>
	);
}

export function TopicCard({
	page,
	topic,
	onPick,
}: {
	page: ExpertisePage;
	topic: ExpertTopic;
	onPick: (picked: Picked) => void;
}) {
	const children = page.topics
		.filter((item) => item.parent === topic.name)
		.toSorted((left, right) => right.score - left.score);
	return (
		<Card
			title={topic.name}
			head={
				topic.parent === null ? null : (
					<button
						type="button"
						className={clsx(styles.pick)}
						onClick={() => onPick({ kind: "topic", id: topic.parent ?? "" })}
					>
						{topic.parent}
					</button>
				)
			}
		>
			{topic.description === null ? null : (
				<p className={clsx(styles.text)}>{topic.description}</p>
			)}
			<p className={clsx(styles.soft)}>
				<Hint tip={expertiseCopy.scoreTip}>
					{expertiseCopy.score(topic.score)}
				</Hint>
			</p>
			<AssertionList
				page={page}
				subject={{ kind: "topic", id: topic.name }}
				onPick={onPick}
			/>
			{children.length === 0 ? null : (
				<>
					<h3 className={clsx(styles.kicker)}>{expertiseCopy.topicsUnder}</h3>
					<ul className={clsx(styles.list)}>
						{children.slice(0, shortList).map((child) => (
							<li key={child.name} className={clsx(styles.item)}>
								<button
									type="button"
									className={clsx(styles.pick)}
									onClick={() => onPick({ kind: "topic", id: child.name })}
								>
									{child.name}
								</button>
								<span className={clsx(styles.right)}>
									{child.score.toFixed(2)}
								</span>
							</li>
						))}
					</ul>
				</>
			)}
		</Card>
	);
}
