/** The tabs of the Memories page. `all` shows every memory, each state tab shows the memories in that state, and `merges` shows the groups that the newest review suggests to merge. */
export const memoryTabs = [
	"all",
	"conflicting",
	"unverified",
	"verified",
	"suppressed",
	"superseded",
	"merges",
] as const;

export type MemoryTab = (typeof memoryTabs)[number];

export type MemoriesView = { tab: MemoryTab };

export const memoriesViewDefaults: MemoriesView = { tab: "all" };

/** The kinds of memory that the central store holds. */
export const memoryKinds = [
	"lesson",
	"precedent",
	"ruling",
	"flake",
	"infra_notice",
] as const;
