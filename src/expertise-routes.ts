import type {
	ExpertiseCache,
	ExpertiseWrite,
	MergeOutcome,
} from "./expertise-cache.ts";
import {
	assertionsOf,
	batchVerdicts,
	correctionBody,
	mergeDecisions,
} from "./expertise-page.ts";
import { expertiseCopy } from "./expertise-terms.ts";
import { routeTable } from "./route-table.ts";

export type ExpertiseRouteOptions = {
	cache: ExpertiseCache;
	/** The Slack member ID of the settings, which corrections go out as. */
	author: () => string | null;
};

/** The routes of the Expertise tab: the stored graph and its refresh, the assertions of a person or a topic, and the writes that grade the graph. */
export function expertiseRoutes(options: ExpertiseRouteOptions) {
	const { cache } = options;
	const asAuthor = async (
		act: (author: string) => Promise<Response>,
	): Promise<Response> => {
		const author = options.author();
		return author === null
			? Response.json({ error: expertiseCopy.noAuthor }, { status: 422 })
			: act(author);
	};
	/** A daemon can take minutes to answer a write, and Bun closes a connection that is idle for longer than its idle timeout. */
	const slow = (request: Request, server: Bun.Server<undefined>): void =>
		server.timeout(request, 0);
	return routeTable({
		"/api/expertise": {
			GET: () => Response.json(cache.page()),
		},
		"/api/expertise/refresh": {
			POST: () => {
				cache.refresh();
				return Response.json({ refreshing: true }, { status: 202 });
			},
		},
		"/api/expertise/assertions": {
			GET: (request) => {
				const query = new URL(request.url).searchParams;
				const person = query.get("person");
				const topic = query.get("topic");
				const graph = cache.graph();
				const of =
					person !== null ? { person } : topic !== null ? { topic } : null;
				if (of === null) {
					return Response.json(
						{ error: "name a person or a topic" },
						{ status: 400 },
					);
				}
				return Response.json({
					assertions: graph === null ? [] : assertionsOf(graph, of),
				});
			},
		},
		"/api/expertise/assertions/:id/withdraw": {
			POST: (request, server) => {
				slow(request, server);
				return asAuthor(async (author) =>
					writeResponse(await cache.withdraw(author, request.params.id)),
				);
			},
		},
		"/api/expertise/corrections": {
			POST: async (request, server) => {
				slow(request, server);
				const parsed = correctionBody.safeParse(
					await request.json().catch(() => null),
				);
				if (!parsed.success) {
					return Response.json(
						{ error: "invalid correction" },
						{ status: 400 },
					);
				}
				const correction = parsed.data;
				return asAuthor(async (author) => {
					const person = cache
						.graph()
						?.people.find((row) => row.id === correction.person);
					if (person === undefined) {
						return Response.json(
							{ error: `no person ${correction.person} in the graph` },
							{ status: 404 },
						);
					}
					if (person.slack_id === null) {
						return Response.json(
							{ error: expertiseCopy.noSlackId(person.name) },
							{ status: 422 },
						);
					}
					return writeResponse(
						await cache.correct(author, person.slack_id, correction),
						(id) => ({ id }),
					);
				});
			},
		},
		"/api/expertise/batches": {
			POST: async (request, server) => {
				slow(request, server);
				const parsed = batchVerdicts.safeParse(
					await request.json().catch(() => null),
				);
				if (!parsed.success) {
					return Response.json({ error: "invalid verdicts" }, { status: 400 });
				}
				return writeResponse(
					await cache.moveBatches(parsed.data.verdicts),
					(batches) => ({ batches }),
				);
			},
		},
		"/api/expertise/merges": {
			POST: async (request, server) => {
				slow(request, server);
				const parsed = mergeDecisions.safeParse(
					await request.json().catch(() => null),
				);
				if (!parsed.success) {
					return Response.json({ error: "invalid decisions" }, { status: 400 });
				}
				return writeResponse(
					await cache.decideMerges(parsed.data.decisions),
					(outcomes) => ({
						merges: outcomes.map(({ id, result }) => ({
							id,
							error: undecidedReason(result),
						})),
					}),
				);
			},
		},
	});
}

/** Why a merge proposal has no decision, or null when the factory took the decision. */
function undecidedReason(result: MergeOutcome["result"]): string | null {
	switch (result) {
		case "decided":
			return null;
		case "no answer":
			return expertiseCopy.noAnswer;
		case "timed out":
			return expertiseCopy.timedOut;
		case "not sent":
			return expertiseCopy.notSent;
		default:
			return result.refused;
	}
}

function writeResponse<T>(
	result: ExpertiseWrite<T>,
	body: (done: T) => unknown = () => ({ ok: true }),
): Response {
	if (result === "no graph") {
		return Response.json(
			{ error: "no factory served the expertise graph yet" },
			{ status: 409 },
		);
	}
	if (result === "not served") {
		return Response.json(
			{ error: "the factory does not serve the expertise graph" },
			{ status: 404 },
		);
	}
	if (result === "timed out") {
		return Response.json({ error: expertiseCopy.timedOut }, { status: 504 });
	}
	if (result === null) {
		return Response.json({ error: expertiseCopy.noAnswer }, { status: 502 });
	}
	if ("refused" in result) {
		return Response.json({ error: result.refused }, { status: 422 });
	}
	return Response.json(body(result.done));
}
