import { useQuery } from "@tanstack/react-query";
import { Group } from "lucide-react";
import { useState } from "react";

import { board } from "./board-styles.ts";
import { Button } from "./button.tsx";
import { Dropdown } from "./dropdown.tsx";
import {
	defaultFilter,
	type ExpertiseFilter,
	filterCount,
} from "./expertise-filter.ts";
import { ExpertiseFilterMenu } from "./expertise-filters.tsx";
import type { ExpertisePage } from "./expertise-page.ts";
import { ReviewView } from "./expertise-review.tsx";
import { styles } from "./expertise-styles.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { PeopleView, type Picked, TopicsView } from "./expertise-views.tsx";
import { PageLoading } from "./loading.tsx";
import { ToolbarHeader, ViewSegments } from "./page-toolbar.tsx";
import { RefreshButton } from "./poll-freshness.tsx";
import { useExpertiseRefresh } from "./queries-expertise.ts";
import { pageQuery } from "./queries-page.ts";
import { Segment } from "./segment.tsx";
import { AppShell } from "./shell.tsx";
import { filterEmptyLabel, navLabel } from "./terms.ts";
import { TextInput } from "./text-input.tsx";
import { phoneGutter, projectHeaderLayout } from "./tokens.stylex.ts";
import { frame, headerControlStyle } from "./ui-styles.ts";
import { clsx } from "./ui.ts";
import { useUrlParam } from "./url-param.ts";

const viewIds = ["people", "topics", "review"] as const;

type ExpertiseView = (typeof viewIds)[number];

const isView = (value: string | null): value is ExpertiseView =>
	viewIds.some((id) => id === value);

function Status({ page }: { page: ExpertisePage }) {
	if (page.refreshing && page.factory === null) {
		return <p className={clsx(styles.note)}>{expertiseCopy.refreshing}</p>;
	}
	const failure =
		page.refused !== null
			? expertiseCopy.refused(page.refusedBy ?? "", page.refused)
			: page.notServed
				? expertiseCopy.notServed
				: page.unreachable
					? expertiseCopy.unreachable
					: null;
	if (failure === null) {
		return null;
	}
	return (
		<p className={clsx(page.refused === null ? styles.note : styles.warn)}>
			{page.factory === null
				? failure
				: `${failure} ${expertiseCopy.lastReadFailed}`}
		</p>
	);
}

export function Page() {
	const [param, setParam] = useUrlParam("view");
	const view: ExpertiseView = isView(param) ? param : "people";
	const [picked, setPicked] = useState<Picked>(null);
	const [filter, setFilter] = useState<ExpertiseFilter>(defaultFilter);
	const [filterOpen, setFilterOpen] = useState(false);
	const [groupBy, setGroupBy] = useState<"none" | "team">("none");
	const expertise = useQuery(pageQuery.expertise);
	const refresh = useExpertiseRefresh();
	const page = expertise.data;
	const fetchedAt =
		page?.fetchedAt == null ? undefined : Date.parse(page.fetchedAt);
	const views = [
		{ id: "people", label: expertiseCopy.views.people },
		{ id: "topics", label: expertiseCopy.views.topics },
		{
			id: "review",
			label: expertiseCopy.reviewView(
				(page?.batches.length ?? 0) + (page?.merges.length ?? 0),
			),
		},
	];
	return (
		<AppShell>
			<main
				className={clsx(
					frame.page,
					phoneGutter.page,
					frame.wide,
					frame.fill,
					board.pageTop,
				)}
			>
				<ToolbarHeader
					title={navLabel.expertise}
					subtitle={expertiseCopy.subtitle}
					views={
						<ViewSegments
							views={views}
							view={view}
							onView={(id) => setParam(id === "people" ? null : id)}
						/>
					}
				>
					{view !== "review" &&
					(filterCount(filter) > 0 || filter.search.trim() !== "") ? (
						<Button
							id="expertise-clear-filters"
							icon="funnel-x"
							label={filterEmptyLabel.clear}
							onClick={() =>
								setFilter({ ...defaultFilter, withPeople: filter.withPeople })
							}
						/>
					) : null}
					<RefreshButton
						id="expertise-refresh"
						queryKey={pageQuery.expertise.queryKey}
						refreshing={page?.refreshing === true || refresh.isPending}
						onRefresh={() => refresh.mutate()}
						{...(fetchedAt === undefined ? {} : { fetchedAt })}
					/>
					{view !== "review" ? (
						<TextInput
							id="expertise-search"
							width={projectHeaderLayout.find}
							type="search"
							icon="search"
							aria-label={expertiseCopy.search}
							placeholder={expertiseCopy.searchShort}
							value={filter.search}
							onChange={(event) =>
								setFilter({ ...filter, search: event.target.value })
							}
						/>
					) : null}
					{view !== "review" && page !== undefined ? (
						<ExpertiseFilterMenu
							page={page}
							filter={filter}
							view={view}
							open={filterOpen}
							onOpen={setFilterOpen}
							onChange={setFilter}
						/>
					) : null}
					{view !== "review" && page !== undefined ? (
						<Dropdown
							id="expertise-group"
							label={expertiseCopy.groupBy}
							icon={Group}
							style={headerControlStyle.control}
							steadyWidth
							value={groupBy}
							choices={(["none", "team"] as const).map((id) => ({
								id,
								label: `${expertiseCopy.groupBy} ${expertiseCopy.group[id]}`,
							}))}
							onChange={(id) => setGroupBy(id === "team" ? "team" : "none")}
						/>
					) : null}
					{view === "topics" ? (
						<span className={clsx(headerControlStyle.group)}>
							<Segment
								id="expertise-with-people"
								label={
									filter.withPeople
										? expertiseCopy.showPeople.on
										: expertiseCopy.showPeople.off
								}
								steadyLabels={[
									expertiseCopy.showPeople.on,
									expertiseCopy.showPeople.off,
								]}
								on={filter.withPeople}
								onClick={() =>
									setFilter({ ...filter, withPeople: !filter.withPeople })
								}
							/>
						</span>
					) : null}
				</ToolbarHeader>
				{page === undefined ? (
					<PageLoading />
				) : (
					<>
						<Status page={page} />
						{view === "people" ? (
							<div className={clsx(styles.stage)}>
								<PeopleView
									page={page}
									picked={picked}
									onPick={setPicked}
									grouped={groupBy === "team"}
									filter={filter}
								/>
							</div>
						) : view === "topics" ? (
							<div className={clsx(styles.stage)}>
								<TopicsView
									page={page}
									picked={picked}
									onPick={setPicked}
									grouped={groupBy === "team"}
									filter={filter}
								/>
							</div>
						) : (
							<ReviewView page={page} />
						)}
					</>
				)}
			</main>
		</AppShell>
	);
}
