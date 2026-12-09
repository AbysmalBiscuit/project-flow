import { z } from "zod";

import type { Configuration } from "./configuration.ts";
import {
	parseConfiguration,
	projectRef as projectRefSchema,
} from "./configuration.ts";
import { stateSourceKey } from "./counts.ts";
import type {
	BackendViews,
	SettingsProject,
	SettingsSnapshot,
} from "./domain.ts";
import type { FactoryEntry } from "./factories.ts";
import type { FactoryTokenReport } from "./factory-tokens.ts";
import type { StatusType } from "./kinds.ts";
import type { FoundProject } from "./ports.ts";
import { samePin } from "./project-ref.ts";
import { knownRepos, settingsProjects } from "./settings-catalogue.ts";

export function settingsResponse(
	configuration: Configuration,
	backends: BackendViews,
	catalogue: FoundProject[],
	discoveryErrors: string[],
	snapshots: SettingsSnapshot[],
	factoryTokenReports: FactoryTokenReport[],
	factoryEntries: FactoryEntry[],
	discovering: boolean,
): Configuration &
	BackendViews & {
		projects: SettingsProject[];
		/** The error of each declared host whose repo discovery failed. */
		discoveryErrors: string[];
		factoryTokenReports: FactoryTokenReport[];
		factoryEntries: FactoryEntry[];
		stateSources: StateSource[];
		/** A discovery runs, so `projects` can still change. */
		discovering?: true;
	} {
	return {
		...configuration,
		...backends,
		projects: settingsProjects(configuration, catalogue, snapshots),
		discoveryErrors,
		factoryTokenReports,
		factoryEntries,
		stateSources: stateSources(snapshots),
		...(discovering ? { discovering: true as const } : {}),
	};
}

/** The boards whose statuses and labels the user maps onto user states. */
export type StateSource = {
	key: string;
	projects: string[];
	/** Each tracker status, with the category that places it when no mapping names it. */
	statuses: { name: string; category: StatusType }[];
};

function stateSources(snapshots: readonly SettingsSnapshot[]): StateSource[] {
	const sources = new Map<string, StateSource>();
	for (const row of snapshots) {
		const key = stateSourceKey(row.board, row.key, row.host);
		const source = sources.get(key) ?? { key, projects: [], statuses: [] };
		source.projects.push(row.name);
		for (const status of row.board?.statuses ?? []) {
			if (!source.statuses.some((known) => known.name === status.name)) {
				source.statuses.push({
					name: status.name,
					category: status.statusType,
				});
			}
		}
		sources.set(key, source);
	}
	return [...sources.values()];
}

function withoutTrackers(text: string): string {
	const trimmed = text.trim();
	if (trimmed === "") {
		return text;
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(trimmed);
	} catch {
		return text;
	}
	if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
		return text;
	}
	const {
		trackers: _trackers,
		forges: _forges,
		switches: _switches,
		hints: _hints,
		projects: _projects,
		discoveryErrors: _discoveryErrors,
		factoryTokenReports: _factoryTokenReports,
		factoryEntries: _factoryEntries,
		stateSources: _stateSources,
		baselineTracked: _baselineTracked,
		baselinePinnedProjects: _baselinePinnedProjects,
		baselineShowNeedsYou: _baselineShowNeedsYou,
		discovering: _discovering,
		...configuration
	} = parsed as Record<string, unknown>;
	return JSON.stringify(configuration);
}

function applyRefEdits(
	live: Configuration["tracked"],
	baseline: Configuration["tracked"],
	draft: Configuration["tracked"],
): Configuration["tracked"] {
	const removed = baseline.filter(
		(ref) => !draft.some((item) => samePin(item, ref)),
	);
	const added = draft.filter(
		(ref) => !baseline.some((item) => samePin(item, ref)),
	);
	const kept = live.filter(
		(ref) => !removed.some((item) => samePin(item, ref)),
	);
	return [
		...kept,
		...added.filter((ref) => !kept.some((item) => samePin(item, ref))),
	];
}

const refBaseline = z.object({
	baselineTracked: z.array(z.unknown()).optional(),
	baselinePinnedProjects: z.array(z.unknown()).optional(),
	baselineShowNeedsYou: z.boolean().optional(),
});

function refList(value: unknown): Configuration["tracked"] | undefined {
	if (!Array.isArray(value)) {
		return undefined;
	}
	const refs: Configuration["tracked"] = [];
	for (const item of value) {
		const parsed = projectRefSchema.safeParse(item);
		if (!parsed.success) {
			return undefined;
		}
		refs.push(parsed.data);
	}
	return refs;
}

export function rejectUnknownBotKeys(
	parsed: Configuration,
	live: Configuration,
	snapshots: SettingsSnapshot[],
	catalogue: FoundProject[],
): string | null {
	const known = knownRepos(snapshots, catalogue);
	const previous = new Set(Object.keys(live.expectedBots ?? {}));
	for (const key of Object.keys(parsed.expectedBots ?? {})) {
		if (known.has(key) || previous.has(key)) {
			continue;
		}
		return `invalid configuration: expectedBots.${key}`;
	}
	return null;
}

export function mergedSettingsWrite(
	live: Configuration,
	parsed: Configuration,
	text: string,
): Configuration {
	let raw: unknown = null;
	try {
		raw = JSON.parse(text);
	} catch {
		raw = null;
	}
	const baseline = refBaseline.safeParse(raw);
	const sent = baseline.success ? baseline.data : {};
	const trackedBaseline = refList(sent.baselineTracked);
	const pinsBaseline = refList(sent.baselinePinnedProjects);
	// A save from stale settings sends the value it loaded. Only a value that
	// differs from that baseline is an edit of the toggle.
	const showNeedsYou =
		sent.baselineShowNeedsYou === parsed.overview.showNeedsYou
			? live.overview.showNeedsYou
			: parsed.overview.showNeedsYou;
	const tracked =
		trackedBaseline === undefined
			? parsed.tracked
			: applyRefEdits(live.tracked, trackedBaseline, parsed.tracked);
	const pins =
		pinsBaseline === undefined
			? parsed.pinnedProjects
			: applyRefEdits(live.pinnedProjects, pinsBaseline, parsed.pinnedProjects);
	return {
		...parsed,
		overview: { ...parsed.overview, showNeedsYou },
		tracked,
		pinnedProjects: pins.filter((pin) =>
			tracked.some((item) => samePin(item, pin)),
		),
	};
}

export function sameTracked(
	before: Configuration["tracked"],
	after: Configuration["tracked"],
): boolean {
	if (before.length !== after.length) {
		return false;
	}
	return before.every((pin, index) => {
		const next = after[index];
		return next !== undefined && samePin(pin, next);
	});
}

export function viewOnlyChange(
	before: Configuration,
	after: Configuration,
): boolean {
	const {
		projectViews: previousViews,
		overview: previousOverview,
		theme: previousTheme,
		states: previousStates,
		stateMappings: previousMappings,
		pinnedProjects: previousPins,
		factoriesView: previousFactoriesView,
		memoriesView: previousMemoriesView,
		expertiseView: previousExpertiseView,
		...rest
	} = before;
	const {
		projectViews: nextViews,
		overview: nextOverview,
		theme: nextTheme,
		states: nextStates,
		stateMappings: nextMappings,
		pinnedProjects: nextPins,
		factoriesView: nextFactoriesView,
		memoriesView: nextMemoriesView,
		expertiseView: nextExpertiseView,
		...kept
	} = after;
	const restSame = JSON.stringify(rest) === JSON.stringify(kept);
	const viewsChanged =
		JSON.stringify(previousViews) !== JSON.stringify(nextViews);
	const overviewChanged =
		JSON.stringify(previousOverview) !== JSON.stringify(nextOverview);
	const themeChanged = previousTheme !== nextTheme;
	const pinsChanged = JSON.stringify(previousPins) !== JSON.stringify(nextPins);
	const statesChanged =
		JSON.stringify([previousStates, previousMappings]) !==
		JSON.stringify([nextStates, nextMappings]);
	const factoriesViewChanged =
		JSON.stringify(previousFactoriesView) !== JSON.stringify(nextFactoriesView);
	const memoriesViewChanged =
		JSON.stringify(previousMemoriesView) !== JSON.stringify(nextMemoriesView);
	const expertiseViewChanged =
		JSON.stringify(previousExpertiseView) !== JSON.stringify(nextExpertiseView);
	return (
		restSame &&
		(viewsChanged ||
			expertiseViewChanged ||
			factoriesViewChanged ||
			memoriesViewChanged ||
			overviewChanged ||
			themeChanged ||
			statesChanged ||
			pinsChanged)
	);
}

export function readSettingsWrite(text: string): Configuration {
	return parseConfiguration(withoutTrackers(text));
}
