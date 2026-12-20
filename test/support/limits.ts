import { spyOn } from "bun:test";

/** Ends each time limit 500 times sooner: the 5 s limit of a factory request after 10 ms, and a 180 s limit after 360 ms. */
export function shortLimits() {
	const timeout = AbortSignal.timeout.bind(AbortSignal);
	return spyOn(AbortSignal, "timeout").mockImplementation((ms) =>
		timeout(ms / 500),
	);
}

/** Gives `body` after `ms`, unless the app ends the request first. */
export function answerAfter(
	ms: number,
	body: unknown,
	signal: AbortSignal | null | undefined,
): Promise<unknown> {
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => resolve(body), ms);
		signal?.addEventListener("abort", () => {
			clearTimeout(timer);
			reject(signal.reason as Error);
		});
	});
}
