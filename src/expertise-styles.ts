import * as stylex from "@stylexjs/stylex";

import {
	colours,
	font,
	measure,
	media,
	radius,
	space,
	type,
} from "./tokens.stylex.ts";

export const styles = stylex.create({
	split: {
		display: "grid",
		gap: space.lg,
		alignItems: "stretch",
		flex: "1 1 auto",
		minHeight: 0,
		gridTemplateColumns: {
			default: "minmax(0, 2fr) minmax(0, 1fr)",
			[media.phone]: "minmax(0, 1fr)",
		},
		gridTemplateRows: {
			default: "minmax(0, 1fr)",
			[media.phone]: "auto",
		},
	},
	splitSolo: {
		gridTemplateColumns: "minmax(0, 1fr)",
	},
	stage: {
		display: "flex",
		flexDirection: "column",
		flex: "1 1 auto",
		minHeight: 0,
	},
	detail: {
		minHeight: 0,
		overflowY: "auto",
	},
	stack: {
		display: "flex",
		flexDirection: "column",
		gap: space.lg,
	},
	tools: {
		display: "flex",
		gap: space.sm,
		alignItems: "center",
		marginBottom: space.md,
	},
	note: {
		margin: `0 0 ${space.md}`,
		color: colours.inkSoft,
		fontSize: type.small,
	},
	warn: {
		margin: `${space.sm} 0 0`,
		color: colours.danger,
		fontSize: type.small,
	},
	kicker: {
		margin: `${space.md} 0 ${space.xs}`,
		color: colours.inkSoft,
		fontSize: type.kicker,
		letterSpacing: type.kickerTrack,
		textTransform: "uppercase",
	},
	list: {
		margin: 0,
		padding: 0,
		listStyle: "none",
	},
	item: {
		display: "flex",
		flexWrap: "wrap",
		gap: space.xs,
		alignItems: "baseline",
		padding: `${space.xs} 0`,
		borderBottomWidth: { default: measure.hairline, ":last-child": 0 },
		borderBottomStyle: "solid",
		borderBottomColor: colours.line,
		color: colours.ink,
		fontSize: type.menu,
	},
	pick: {
		padding: 0,
		borderWidth: 0,
		backgroundColor: "transparent",
		color: colours.link,
		fontFamily: "inherit",
		fontSize: "inherit",
		cursor: "pointer",
		textAlign: "left",
	},
	evidenceLine: {
		display: "flex",
		flexBasis: "100%",
		flexWrap: "wrap",
		gap: space.sm,
		alignItems: "center",
	},
	evidenceList: {
		flexBasis: "100%",
		paddingLeft: space.md,
	},
	rowActions: {
		display: "flex",
		gap: space.xs,
		alignItems: "center",
		marginLeft: "auto",
	},
	soft: {
		color: colours.inkSoft,
		fontSize: type.small,
	},
	topic: {
		padding: `${space.twoXs} ${space.sm}`,
		borderRadius: radius.pill,
		backgroundColor: colours.surfaceMuted,
		color: colours.ink,
		fontWeight: type.weight,
	},
	right: {
		marginLeft: "auto",
		color: colours.inkSoft,
		fontSize: type.small,
		fontVariantNumeric: "tabular-nums",
	},
	link: {
		color: colours.link,
		fontFamily: font.mono,
		fontSize: type.lane,
		overflowWrap: "anywhere",
	},
	text: {
		margin: 0,
		color: colours.ink,
		fontSize: type.menu,
	},
	actions: {
		display: "flex",
		gap: space.sm,
	},
	cardActions: {
		display: "flex",
		gap: space.sm,
		marginTop: space.md,
	},
	table: {
		width: "100%",
		borderCollapse: "collapse",
		fontSize: type.small,
	},
	cell: {
		padding: `${space.xs} ${space.sm} ${space.xs} 0`,
		borderBottomWidth: measure.hairline,
		borderBottomStyle: "solid",
		borderBottomColor: colours.line,
		textAlign: "left",
		verticalAlign: "top",
		overflowWrap: "anywhere",
	},
	head: {
		color: colours.inkSoft,
		fontWeight: type.regular,
	},
});
