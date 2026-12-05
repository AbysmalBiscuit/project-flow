import type { ReactNode } from "react";

import { board } from "./board-styles.ts";
import { Segment } from "./segment.tsx";
import { projectHeaderLayout } from "./tokens.stylex.ts";
import { frame, headerControlStyle } from "./ui-styles.ts";
import { clsx } from "./ui.ts";

/** Page header: the title block on the left, and on the right `views` on a top row with `children` wrapping under it. */
export function ToolbarHeader({
	title,
	subtitle,
	views,
	children,
}: {
	title: ReactNode;
	subtitle: ReactNode;
	views: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className={clsx(board.head, projectHeaderLayout.head)}>
			<div className={clsx(board.identity)}>
				<h1 className={clsx(board.name)}>{title}</h1>
				<p className={clsx(board.counts)}>{subtitle}</p>
			</div>
			<div className={clsx(board.controls, projectHeaderLayout.toolbar)}>
				<div className={clsx(board.viewRow)}>{views}</div>
				<div className={clsx(board.toolbar)}>{children}</div>
			</div>
		</div>
	);
}

/** Segmented control that switches the page view, one Segment per view. */
export function ViewSegments({
	views,
	view,
	onView,
}: {
	views: readonly { id: string; label: string }[];
	view: string;
	onView: (id: string) => void;
}) {
	return (
		<fieldset className={clsx(headerControlStyle.group)}>
			<legend className={clsx(frame.visuallyHidden)}>Views</legend>
			{views.map((item) => (
				<Segment
					key={item.id}
					id={`view-${item.id}`}
					label={item.label}
					on={view === item.id}
					onClick={() => onView(item.id)}
				/>
			))}
		</fieldset>
	);
}
