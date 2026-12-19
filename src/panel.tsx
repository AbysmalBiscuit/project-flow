import { useQuery } from "@tanstack/react-query";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";

import { useTrackerLabel } from "./backend-labels.ts";
import { board } from "./board-styles.ts";
import { Button } from "./button.tsx";
import { CopyText } from "./copy-text.tsx";
import type {
	GraphEnd,
	NeedsYouItem,
	ProjectReport,
	ThreadComment,
} from "./domain.ts";
import { menuOwnsEscape } from "./focus.ts";
import { Loading } from "./loading.tsx";
import {
	CommentTree,
	RelationList,
	RunSection,
	WhySection,
} from "./panel-sections.tsx";
import { panel } from "./panel-styles.ts";
import { pathProject, projectPath } from "./paths.ts";
import { MergeButton, usePullMerge } from "./pull-merge.tsx";
import { usePostReply } from "./queries-actions.ts";
import { pageQueryClient } from "./queries-client.ts";
import { pageQuery } from "./queries-page.ts";
import { RunAction } from "./run-action.tsx";
import { QueuedChip } from "./run-marks.tsx";
import { RunStartButton } from "./run-start-button.tsx";
import { RunThread } from "./run-thread.tsx";
import { openTicket } from "./selection.ts";
import { SendButton, SendText } from "./send-box.tsx";
import { useLaneColour } from "./state-colours.ts";
import { tonedProps } from "./state-tone.ts";
import {
	closePanelLabel,
	collapsePanelLabel,
	copyTextCopy,
	expandPanelLabel,
	openOnLabel,
	openPullLabel,
	projectPageLabel,
	pullButtonLabel,
	stateLabel,
	threadFailedLabel,
	threadLoadingLabel,
	threadMissingLabel,
	threadRetryLabel,
} from "./terms.ts";
import { namedEntry, sameTicketKey, type TicketRef } from "./ticket-key.ts";
import { clsx } from "./ui.ts";

type ReplyTarget = {
	parentId?: string;
	kind: ThreadComment["kind"];
};

function needsYouItem(
	report: ProjectReport | null,
	ticket: TicketRef,
): NeedsYouItem | null {
	const section = report?.sections.find((item) => item.id === "needsYou");
	return namedEntry(section?.needsYou ?? [], ticket) ?? null;
}

/**
 * What the cached reports of other projects know about a ticket outside
 * them: an outside parent or a graph link end. An end with a known state
 * comes first.
 */
function outsideTicket(ticket: TicketRef): GraphEnd | undefined {
	const ends = pageQueryClient
		.getQueriesData<ProjectReport | null>({ queryKey: ["project"] })
		.flatMap(([, report]) =>
			report === null || report === undefined
				? []
				: [
						...report.outsideParents,
						...report.graphLinks.flatMap((link) => [link.from, link.to]),
					],
		)
		.filter(
			(end) =>
				sameTicketKey(end.project, ticket.project) &&
				sameTicketKey(end.key, ticket.key),
		);
	return ends.find((end) => end.state !== undefined) ?? ends[0];
}

function subscribeReports(listener: () => void): () => void {
	return pageQueryClient.getQueryCache().subscribe(listener);
}

/**
 * The side panel of one ticket. It reads the ticket from the cached report of
 * the ticket's project, else from what other cached reports know about it.
 */
export function TicketPanel({
	ticket,
	onClose,
	dock = false,
}: {
	ticket: TicketRef;
	onClose: () => void;
	dock?: boolean;
}) {
	const { tracker, project, key: ticketKey, host: pullHost } = ticket;
	const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
	const [draft, setDraft] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [picked, setPicked] = useState(false);
	const [expanded, setExpanded] = useState(false);
	const threadQuery = useQuery(
		pageQuery.thread(tracker, project, ticketKey, pullHost),
	);
	const reportQuery = useQuery(pageQuery.project(project, "all"));
	const report = reportQuery.data ?? null;
	const view = namedEntry(report?.tickets ?? [], ticket);
	const readOutside = useCallback(() => outsideTicket(ticket), [ticket]);
	const outside = useSyncExternalStore(
		subscribeReports,
		readOutside,
		readOutside,
	);
	const known = view ?? outside;
	const item = needsYouItem(report, ticket);
	const merge = usePullMerge(
		view?.awaitingPulls ?? [],
		view?.unlinkedPr === true ? onClose : undefined,
	);
	useEffect(() => {
		if (report !== null && report.tracker !== tracker) {
			openTicket({ ...ticket, tracker: report.tracker }, "replace");
		}
	}, [report, tracker, ticket]);
	const reply = usePostReply(tracker, project, ticketKey, pullHost);
	const replyTarget = {
		tracker,
		project,
		key: ticketKey,
		...(pullHost === undefined ? {} : { host: pullHost }),
	};
	const pending = reply.isPending;
	const root = useRef<HTMLElement>(null);
	const slot = useRef<HTMLDivElement>(null);
	const opener = useRef<HTMLElement | null>(null);
	const onCloseRef = useRef(onClose);
	const expandedRef = useRef(expanded);
	onCloseRef.current = onClose;
	expandedRef.current = expanded;
	useEffect(() => {
		if (item?.answered === true) {
			setPicked(false);
		}
	}, [item?.answered]);
	const read = threadQuery.isError
		? { status: "failed" as const }
		: threadQuery.data;
	const thread = read?.status === "ready" ? read.thread : null;
	const missing = read?.status === "missing";
	const failed = read?.status === "failed";
	const loadingThread = threadQuery.isFetching || read?.status === "pending";
	useLayoutEffect(() => {
		const active = document.activeElement;
		opener.current =
			active instanceof HTMLElement && root.current?.contains(active) !== true
				? active
				: null;
	}, []);
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (
				event.key !== "Escape" ||
				event.defaultPrevented ||
				event.ctrlKey ||
				event.metaKey
			) {
				return;
			}
			if (menuOwnsEscape()) {
				return;
			}
			event.preventDefault();
			if (expandedRef.current) {
				setExpanded(false);
				return;
			}
			const target = opener.current;
			onCloseRef.current();
			setTimeout(() => {
				if (target?.isConnected === true) {
					target.focus();
				}
			}, 0);
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, []);
	async function pick(option: number): Promise<void> {
		if (pending || picked) {
			return;
		}
		setError(null);
		try {
			await reply.mutateAsync({ ...replyTarget, option });
			setPicked(true);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Reply failed");
		}
	}
	async function send(target: ReplyTarget): Promise<void> {
		if (draft.trim() === "" || pending) {
			return;
		}
		setError(null);
		try {
			await reply.mutateAsync({
				...replyTarget,
				body: draft,
				...(target.parentId === undefined ? {} : { parentId: target.parentId }),
				kind: target.kind,
			});
			setDraft("");
			setReplyTo(null);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Reply failed");
		}
	}
	const trackerName = useTrackerLabel()(tracker);
	const href = thread?.url ?? known?.url;
	const projectHref =
		report === null || pathProject(window.location.pathname) === project
			? undefined
			: projectPath(project, ticket);
	const state = known?.state;
	const laneName =
		view?.lane ?? (state === undefined ? undefined : stateLabel[state]);
	const laneState =
		report?.lanes.find((lane) => lane.name === view?.lane)?.statusType ?? state;
	const laneColour = useLaneColour();
	const stateName = state ?? "unknown";
	const [cover, setCover] = useState<HTMLElement | null>(null);
	const host = useRef<HTMLDivElement | null>(null);
	useLayoutEffect(() => {
		const stage = host.current?.parentElement;
		if (stage === null || stage === undefined || dock) {
			setCover(null);
			return;
		}
		const node = document.createElement("div");
		node.dataset.panelCover = "";
		node.hidden = true;
		stage.append(node);
		setCover(node);
		return () => {
			// eslint-disable-next-line react-hooks/exhaustive-deps -- the cleanup needs the node of that time
			const aside = root.current;
			// eslint-disable-next-line react-hooks/exhaustive-deps -- the cleanup needs the node of that time
			const place = host.current;
			if (
				aside !== null &&
				place !== null &&
				aside.parentElement !== place &&
				place.isConnected
			) {
				place.append(aside);
			}
			node.remove();
			setCover(null);
		};
	}, [dock]);
	useLayoutEffect(() => {
		if (cover === null) {
			return;
		}
		cover.hidden = !expanded;
		cover.className = expanded ? clsx(panel.cover) : "";
	}, [cover, expanded]);

	const aside = (
		<aside
			className={clsx(
				panel.panel,
				dock && panel.docked,
				expanded && panel.expanded,
			)}
			aria-label="Ticket thread"
			data-panel={ticketKey}
			data-state={stateName}
			data-expanded={expanded ? "true" : "false"}
			ref={root}
		>
			<div className={clsx(panel.head)}>
				<div className={clsx(panel.headRow)}>
					{view?.queued === undefined ? null : (
						<QueuedChip queued={view.queued} />
					)}
					{view?.runStart === undefined ? null : (
						<RunStartButton
							ticket={ticket}
							start={view.runStart}
							mergeChoices={view.factoryRun === undefined ? merge.choices : []}
						/>
					)}
					{view?.factoryRun === undefined ? null : (
						<RunAction run={view.factoryRun} mergeChoices={merge.choices} />
					)}
					{view?.runStart === undefined && view?.factoryRun === undefined ? (
						<MergeButton choices={merge.choices} />
					) : null}
					{merge.feedback}
					<span className={clsx(panel.actions)}>
						{dock ? null : (
							<Button
								icon={expanded ? "shrink" : "expand"}
								name={expanded ? collapsePanelLabel : expandPanelLabel}
								onClick={() => setExpanded((open) => !open)}
							/>
						)}
						<Button icon="x" name={closePanelLabel} onClick={onClose} />
					</span>
				</div>
				<div className={clsx(panel.keyLine)}>
					<CopyText
						text={ticketKey}
						name={copyTextCopy.ticketKey}
						style={[panel.key, panel.headKey]}
					/>
					<span className={clsx(panel.actions)}>
						{projectHref === undefined ? null : (
							<Button href={projectHref} label={projectPageLabel} />
						)}
						{href === undefined ? null : (
							<Button
								href={href}
								icon="external-link"
								iconSide="right"
								label={trackerName}
								name={openOnLabel(trackerName)}
							/>
						)}
						{view?.pullUrl === undefined ? null : (
							<Button
								href={view.pullUrl}
								newTab
								icon="external-link"
								iconSide="right"
								label={pullButtonLabel}
								name={openPullLabel(view.pullForge)}
							/>
						)}
					</span>
				</div>
			</div>
			{missing ? (
				<p className={clsx(panel.note)}>{threadMissingLabel}</p>
			) : null}
			{failed ? (
				<p className={clsx(panel.note)}>
					{threadFailedLabel}{" "}
					<Button
						label={threadRetryLabel}
						data-retry="thread"
						disabled={loadingThread}
						onClick={() => {
							void threadQuery.refetch();
						}}
					/>
				</p>
			) : null}
			{thread === null && (loadingThread || (!missing && !failed)) ? (
				<Loading label={threadLoadingLabel} />
			) : null}
			{thread !== null || known !== undefined ? (
				<h2 className={clsx(panel.heading)}>{thread?.title ?? known?.title}</h2>
			) : null}
			{laneName === undefined ? null : (
				<p className={clsx(panel.state)}>
					<span
						{...tonedProps(
							laneColour(laneName),
							laneState,
							board.laneMark,
							board.laneMarkGap,
						)}
					/>
					{laneName}
				</p>
			)}
			{item === null ? null : (
				<WhySection
					item={item}
					run={view?.factoryRun}
					pending={pending}
					picked={picked || item.answered}
					onPick={(option) => {
						void pick(option);
					}}
				/>
			)}
			{view?.factoryRun === undefined ? null : (
				<RunSection
					run={view.factoryRun}
					earlier={view.earlierFactoryRuns ?? []}
					pull={view.pull}
					pullUrl={view.pullUrl}
					pullForge={view.pullForge}
				/>
			)}
			{view?.factoryRun === undefined ? null : (
				<RunThread key={view.factoryRun.id} run={view.factoryRun} />
			)}
			<RelationList
				label="Blockers"
				relations={view?.blockedBy ?? []}
				onOpen={openTicket}
			/>
			<RelationList
				label="Blocks"
				relations={view?.blocks ?? []}
				onOpen={openTicket}
			/>
			{thread === null ? null : (
				<CommentTree
					comments={thread.comments}
					nested={thread.threaded}
					onReply={(comment) =>
						setReplyTo({
							parentId: comment.parentId ?? comment.id,
							kind: comment.kind,
						})
					}
				/>
			)}
			{missing || failed ? null : (
				<form
					className={clsx(panel.reply)}
					onSubmit={(event) => {
						event.preventDefault();
						void send(replyTo ?? { kind: "comment" });
					}}
				>
					<label className={clsx(panel.label)} htmlFor="ticket-reply">
						Reply
					</label>
					<SendText
						id="ticket-reply"
						aria-label="Reply"
						placeholder="Write a comment"
						value={draft}
						onChange={(event) => setDraft(event.target.value)}
					/>
					<SendButton label="Comment" disabled={pending} />
					{error === null ? null : <p className={clsx(panel.error)}>{error}</p>}
				</form>
			)}
		</aside>
	);
	useLayoutEffect(() => {
		const aside = root.current;
		const place = host.current;
		if (aside === null || place === null) {
			return;
		}
		const target = expanded && cover !== null ? cover : place;
		if (aside.parentElement !== target) {
			target.append(aside);
		}
	});
	return (
		<div ref={host} className={clsx(panel.host)}>
			{expanded && cover !== null ? (
				<div className={clsx(panel.slot)} data-panel-slot="" ref={slot} />
			) : null}
			{aside}
		</div>
	);
}
