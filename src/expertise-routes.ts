import {
	batchVerdict,
	type ExpertiseWriteResult,
	mergeDecisionBody,
} from "./expertise-page.ts";
import type { FactoryReader } from "./ports.ts";
import { routeTable } from "./route-table.ts";

export type ExpertiseRouteOptions = {
	factories: Pick<FactoryReader, "expertise" | "moveBatch" | "decideMerge">;
};

/** The routes of the Expertise tab: the graph, the verdict on a batch in review, and the decision on a merge proposal. */
export function expertiseRoutes(options: ExpertiseRouteOptions) {
	return routeTable({
		"/api/expertise": {
			GET: async () => Response.json(await options.factories.expertise()),
		},
		"/api/expertise/batches/:batch/:verdict": {
			POST: async (request) => {
				const verdict = batchVerdict.safeParse(request.params.verdict);
				if (!verdict.success) {
					return Response.json({ error: "unknown verdict" }, { status: 404 });
				}
				return writeResponse(
					await options.factories.moveBatch(request.params.batch, verdict.data),
				);
			},
		},
		"/api/expertise/merges/:id": {
			POST: async (request) => {
				const parsed = mergeDecisionBody.safeParse(
					await request.json().catch(() => null),
				);
				if (!parsed.success) {
					return Response.json({ error: "invalid decision" }, { status: 400 });
				}
				return writeResponse(
					await options.factories.decideMerge(
						request.params.id,
						parsed.data.decision,
					),
				);
			},
		},
	});
}

function writeResponse(result: ExpertiseWriteResult): Response {
	if (result === "done") {
		return Response.json({ ok: true });
	}
	if (result === "not served") {
		return Response.json(
			{ error: "the factory does not serve the expertise graph" },
			{ status: 404 },
		);
	}
	if (result === null) {
		return Response.json({ error: "no factory answered" }, { status: 502 });
	}
	return Response.json({ error: result.refused }, { status: 422 });
}
