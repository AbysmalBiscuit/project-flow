import * as stylex from "@stylexjs/stylex";
import { type ReactNode, useId, useRef } from "react";

import { colours, measure, radius, space, type } from "./tokens.stylex.ts";
import { clsx } from "./ui.ts";

const styles = stylex.create({
	word: {
		margin: 0,
		padding: 0,
		borderWidth: 0,
		borderRadius: radius.cell,
		backgroundColor: "transparent",
		color: "inherit",
		font: "inherit",
		letterSpacing: "inherit",
		textAlign: "inherit",
		textTransform: "inherit",
		textDecorationLine: "underline",
		textDecorationStyle: "dotted",
		textUnderlineOffset: space.twoXs,
		cursor: "help",
		outline: {
			default: "none",
			":focus-visible": `${measure.focus} solid ${colours.focus}`,
		},
	},
	bubble: {
		position: "fixed",
		positionAnchor: "auto",
		top: "anchor(bottom)",
		right: "auto",
		bottom: "auto",
		left: "anchor(left)",
		positionTryFallbacks: "flip-inline, flip-block, flip-block flip-inline",
		boxSizing: "border-box",
		width: "max-content",
		maxWidth: measure.hint,
		margin: `${space.xs} 0`,
		padding: `${space.xs} ${space.sm}`,
		borderWidth: measure.hairline,
		borderStyle: "solid",
		borderColor: colours.laneLine,
		borderRadius: radius.sm,
		backgroundColor: colours.raised,
		boxShadow: `0 0 ${space.md} ${colours.shadow}`,
		color: colours.ink,
		fontSize: type.meta,
		fontWeight: type.regular,
		letterSpacing: "normal",
		lineHeight: type.line,
		textAlign: "left",
		textTransform: "none",
		whiteSpace: "normal",
		pointerEvents: "none",
	},
});

/**
 * A tooltip for a control that shows on hover and on keyboard focus.
 * The caller spreads `trigger` on the control and renders `bubble` beside it.
 */
export function useHint(tip: string | undefined) {
	const id = useId();
	const bubble = useRef<HTMLSpanElement>(null);
	if (tip === undefined) {
		return { trigger: {}, bubble: null };
	}
	const show = (event: { currentTarget: HTMLElement }) =>
		bubble.current?.showPopover({ source: event.currentTarget });
	const hide = () => bubble.current?.hidePopover();
	return {
		trigger: {
			"aria-describedby": id,
			onMouseEnter: show,
			onMouseLeave: hide,
			onFocus: show,
			onBlur: hide,
		},
		// The popover layer keeps a scrolling table from clipping the text.
		bubble: (
			<span
				ref={bubble}
				id={id}
				role="tooltip"
				popover="auto"
				className={clsx(styles.bubble)}
			>
				{tip}
			</span>
		),
	};
}

/** A word whose meaning shows in a tooltip. */
export function Hint({ tip, children }: { tip: string; children: ReactNode }) {
	const hint = useHint(tip);
	return (
		<>
			<button type="button" className={clsx(styles.word)} {...hint.trigger}>
				{children}
			</button>
			{hint.bubble}
		</>
	);
}
