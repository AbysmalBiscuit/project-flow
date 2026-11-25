import type { FitViewOptions, Viewport } from "@xyflow/react";
import { useCallback, useMemo } from "react";

import type { RunGraph } from "./domain.ts";
import { stageFrameId, type WorkflowLayout } from "./graph-workflow.ts";
import { laidBounds, openingView, paneId } from "./run-graph-model.ts";
import { liveStage } from "./run-stage.tsx";

/** The least zoom at which the opening view shows a whole frame. */
const leastFrameZoom = 0.4;

/** The opening view of the pane. A `diagram` with no run shows the whole graph, inside its bounds. */
export function useOpeningFit(
	graph: RunGraph,
	laid: WorkflowLayout | undefined,
	diagram: boolean,
) {
	// The view opens on the live stage, or on the whole open frame that holds it.
	// A frame too large to read in the pane gives way to its live stage.
	const live = liveStage(graph)?.id;
	const caller = live?.split("/").slice(0, -1).join("/") ?? "";
	const liveFrame = laid?.frames.get(caller);
	const bounds = useMemo(
		() =>
			diagram && laid !== undefined && laid.stages.size > 0
				? laidBounds(laid)
				: null,
		[diagram, laid],
	);
	const fit = useCallback((): FitViewOptions | Viewport => {
		const pane = document.getElementById(paneId);
		if (bounds !== null && pane !== null) {
			return openingView(bounds, {
				width: pane.clientWidth,
				height: pane.clientHeight,
			});
		}
		const readable =
			liveFrame !== undefined &&
			pane !== null &&
			liveFrame.width * leastFrameZoom <= pane.clientWidth &&
			liveFrame.height * leastFrameZoom <= pane.clientHeight;
		const shown = readable ? stageFrameId(caller) : live;
		return {
			maxZoom: 1,
			padding: 0.2,
			...(shown === undefined ? {} : { nodes: [{ id: shown }] }),
		};
	}, [bounds, live, liveFrame, caller]);
	return { bounds, fit };
}
