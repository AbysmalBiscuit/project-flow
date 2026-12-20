import * as stylex from "@stylexjs/stylex";
import {
	ArrowDown,
	ArrowLeftRight,
	ArrowUp,
	ArrowUpDown,
	Bell,
	Check,
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	Copy,
	Expand,
	ExternalLink,
	FunnelX,
	ListFilter,
	type LucideIcon,
	Map as MapIcon,
	Pencil,
	Pin,
	PinOff,
	Search,
	Shrink,
	SlidersHorizontal,
	Trash2,
	WandSparkles,
	X,
} from "lucide-react";
import type { ComponentPropsWithoutRef } from "react";

import { control } from "./control-styles.ts";
import { colours, measure, radius, space, type } from "./tokens.stylex.ts";
import { clsx } from "./ui.ts";

const icons = {
	swap: ArrowLeftRight,
	"arrow-down": ArrowDown,
	"arrow-up": ArrowUp,
	"arrow-up-down": ArrowUpDown,
	bell: Bell,
	check: Check,
	"chevron-down": ChevronDown,
	"chevron-left": ChevronLeft,
	"chevron-right": ChevronRight,
	copy: Copy,
	expand: Expand,
	"external-link": ExternalLink,
	filter: ListFilter,
	"funnel-x": FunnelX,
	map: MapIcon,
	pencil: Pencil,
	pin: Pin,
	"pin-off": PinOff,
	search: Search,
	shrink: Shrink,
	sliders: SlidersHorizontal,
	trash: Trash2,
	wand: WandSparkles,
	x: X,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

const styles = stylex.create({
	button: {
		display: "inline-flex",
		flexShrink: 0,
		gap: space.xs,
		alignItems: "center",
		justifyContent: "center",
		textDecoration: "none",
		whiteSpace: "nowrap",
	},
	iconOnly: {
		width: measure.control,
		padding: 0,
	},
	iconRight: {
		flexDirection: "row-reverse",
	},
	icon: {
		flexShrink: 0,
		width: measure.buttonIcon,
		height: measure.buttonIcon,
	},
	count: {
		display: "inline-flex",
		alignItems: "center",
		justifyContent: "center",
		minWidth: measure.badge,
		padding: `0 ${space.xs}`,
		borderRadius: radius.pill,
		backgroundColor: colours.segment,
		color: colours.ink,
		fontSize: type.kicker,
		lineHeight: 1,
	},
	quiet: {
		borderColor: "transparent",
	},
});

type Content =
	| { icon: IconName; label?: never; name: string }
	| { label: string; icon?: IconName | undefined; name?: string };

type Link = { href: string; newTab?: boolean };

type Native = Omit<
	ComponentPropsWithoutRef<"button">,
	| "children"
	| "className"
	| "style"
	| "title"
	| "type"
	| "aria-label"
	| "aria-pressed"
> & { href?: never; submit?: boolean };

type ButtonProps = Content &
	(Link | Native) & {
		iconSide?: "left" | "right";
		/** `quiet` drops the border and the fill at rest, for a button inside another surface. */
		tone?: "primary" | "strong" | "danger" | "quiet";
		/** Marks a toggle button and shows its on state. */
		pressed?: boolean;
		/** A count badge after the label. */
		count?: number | undefined;
		/** The tooltip, when it differs from `name`. */
		tooltip?: string;
		/** The place of the button in its row or column. */
		layout?: stylex.StyleXStyles<{
			alignSelf?: "flex-start" | "center" | "flex-end";
			marginTop?: string;
			marginLeft?: string;
		}>;
	};

/**
 * One control height for every mix of icon and label. `name`, when given,
 * sets the accessible name and the tooltip. An icon-only button requires it.
 */
export function Button(props: ButtonProps) {
	const {
		icon,
		label,
		name,
		iconSide = "left",
		tone,
		pressed,
		count,
		tooltip,
		layout,
	} = props;
	const Icon = icon === undefined ? null : icons[icon];
	const className = clsx(
		control.box,
		control.off,
		control.press,
		styles.button,
		tone === "primary" && control.primary,
		tone === "strong" && control.strong,
		tone === "danger" && control.danger,
		tone === "quiet" && control.clear,
		tone === "quiet" && styles.quiet,
		pressed === true && control.on,
		label === undefined && styles.iconOnly,
		iconSide === "right" && styles.iconRight,
		control.focus,
		layout,
	);
	const content = (
		<>
			{Icon === null ? null : (
				<Icon className={clsx(styles.icon)} aria-hidden="true" />
			)}
			{label}
			{count === undefined ? null : (
				<span className={clsx(styles.count)}>{count}</span>
			)}
		</>
	);
	if (props.href !== undefined) {
		return (
			<a
				className={className}
				href={props.href}
				aria-label={name}
				title={tooltip ?? name}
				{...(props.newTab === true
					? { target: "_blank", rel: "noopener noreferrer" }
					: {})}
			>
				{content}
			</a>
		);
	}
	const {
		icon: _icon,
		label: _label,
		name: _name,
		iconSide: _iconSide,
		tone: _tone,
		pressed: _pressed,
		count: _count,
		tooltip: _tooltip,
		layout: _layout,
		href: _href,
		submit,
		...native
	} = props;
	return (
		<button
			{...native}
			type={submit === true ? "submit" : "button"}
			className={className}
			aria-label={name}
			aria-pressed={pressed}
			title={tooltip ?? name}
		>
			{content}
		</button>
	);
}
