import * as stylex from "@stylexjs/stylex";

import { colours, measure, space, type } from "./tokens.stylex.ts";

/** The look of a data table inside a card. */
export const tableStyles = stylex.create({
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
