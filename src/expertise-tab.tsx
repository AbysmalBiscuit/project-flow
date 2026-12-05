import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import type { ExpertisePage } from "./expertise-page.ts";
import { ReviewView } from "./expertise-review.tsx";
import { styles } from "./expertise-styles.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { PeopleView, type Picked, TopicsView } from "./expertise-views.tsx";
import { PageLoading } from "./loading.tsx";
import { RefreshButton } from "./poll-freshness.tsx";
import { useExpertiseRefresh } from "./queries-expertise.ts";
import { pageQuery } from "./queries-page.ts";
import { PageFrame } from "./shell.tsx";
import { navLabel } from "./terms.ts";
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
	const [root, setRoot] = useState<string | null>(null);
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
		<PageFrame
			title={navLabel.expertise}
			subtitle={expertiseCopy.subtitle}
			views={views}
			view={view}
			onView={(id) => setParam(id === "people" ? null : id)}
			actions={
				<RefreshButton
					id="expertise-refresh"
					queryKey={pageQuery.expertise.queryKey}
					refreshing={page?.refreshing === true || refresh.isPending}
					onRefresh={() => refresh.mutate()}
					{...(fetchedAt === undefined ? {} : { fetchedAt })}
				/>
			}
			wide
		>
			{page === undefined ? (
				<PageLoading />
			) : (
				<>
					<Status page={page} />
					{view === "people" ? (
						<PeopleView page={page} picked={picked} onPick={setPicked} />
					) : view === "topics" ? (
						<TopicsView
							page={page}
							picked={picked}
							onPick={setPicked}
							root={root}
							onRoot={setRoot}
						/>
					) : (
						<ReviewView page={page} />
					)}
				</>
			)}
		</PageFrame>
	);
}
