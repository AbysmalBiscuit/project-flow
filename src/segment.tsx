import * as stylex from "@stylexjs/stylex";
import type { ComponentPropsWithoutRef } from "react";

import { control } from "./control-styles.ts";
import { type } from "./tokens.stylex.ts";
import { frame, headerControlStyle } from "./ui-styles.ts";
import { clsx } from "./ui.ts";

const sizing = stylex.create({
	bold: { fontWeight: type.weight },
});

type SegmentProps = Omit<
	ComponentPropsWithoutRef<"button">,
	| "children"
	| "className"
	| "style"
	| "type"
	| "role"
	| "aria-pressed"
	| "aria-selected"
> & {
	label: string;
	/** Every label the segment can show. The segment keeps the width of the widest one. */
	steadyLabels?: readonly string[];
	/** The chosen segment. A tab reports it as selected, a toggle as pressed. */
	on?: boolean;
	role?: "tab";
};

/**
 * One choice inside a `headerControlStyle.group`. The group has the shared
 * control height, and the segment fills it.
 */
export function Segment({
	label,
	steadyLabels,
	on,
	role,
	...native
}: SegmentProps) {
	const className = clsx(
		headerControlStyle.segment,
		control.clear,
		native.disabled === true ? control.off : control.offInGroup,
		control.focus,
		on === true && control.on,
	);
	const text =
		steadyLabels === undefined ? (
			label
		) : (
			<span className={clsx(frame.menuLabels)}>
				{steadyLabels.map((steady) => (
					<span
						key={steady}
						className={clsx(
							frame.menuLabel,
							steady !== label && frame.menuLabelOff,
						)}
						aria-hidden={steady !== label}
					>
						{steady}
					</span>
				))}
				{steadyLabels.map((steady) => (
					<span
						key={`${steady}-bold`}
						className={clsx(frame.menuLabel, frame.menuLabelOff, sizing.bold)}
						aria-hidden
					>
						{steady}
					</span>
				))}
			</span>
		);
	if (role === "tab") {
		return (
			<button
				{...native}
				type="button"
				role="tab"
				aria-selected={on}
				className={className}
			>
				{text}
			</button>
		);
	}
	return (
		<button {...native} type="button" aria-pressed={on} className={className}>
			{text}
		</button>
	);
}
