export const memoriesCopy = {
	subtitle:
		"What workcell remembers for each repo, and how people vote on it and correct it.",
	sources: {
		review: "GET /repos/{owner}/{name}/memories/all",
		history: "GET /repos/{owner}/{name}/memories/{id}",
	},
	conflicting: "Conflicting",
	recent: "Newest",
	noRepos: "No factory run names a repo yet.",
	noMemories: "The repo has no memory yet.",
	notServed: (factory: string): string =>
		`${factory} does not serve memories for this repo.`,
	unreachable: (factory: string): string =>
		`${factory} did not answer the memory read.`,
	votes: (votesFor: number, votesAgainst: number): string =>
		`${votesFor} for, ${votesAgainst} against`,
	voteFor: "Vote for",
	voteAgainst: "Vote against",
	voteForTip: "Vote that this memory is right.",
	voteAgainstTip: "Vote that this memory is wrong.",
	history: "History",
	changes: "State changes",
	evidence: "Evidence",
	noChanges: "The memory has no state change.",
	noEvidence: "The memory has no evidence.",
	noHistory: "The factory gives no history of this memory.",
	pick: "Pick a memory to see its history.",
	voteFailed: "The vote did not reach the factory.",
	correctionFailed: "The correction did not reach the factory.",
	mergeFailed:
		"The factory did not answer the merge. It may still apply the merge.",
	merging: "The factory merges the memories...",
	notMergeable: (count: number, total: number): string =>
		`A merge takes only lessons that are not suppressed or superseded. ${count} of the ${total} selected memories cannot merge.`,
	supersede: "Supersede",
	supersedeTip:
		"Replace this memory with a new one, with evidence that its claim is wrong.",
	supersedeTitle: "Supersede this memory?",
	supersedeBody:
		"A new memory replaces this one. Give the evidence that its claim is wrong.",
	newText: "New text",
	evidenceField: "Evidence that the claim is wrong",
	undo: "Undo supersede",
	undoTip: (old: string): string =>
		`Take this memory out of search and give ${old} back its earlier state.`,
	undoTitle: "Undo this supersede?",
	undoBody: (old: string): string =>
		`This memory leaves search, and ${old} takes back its earlier state.`,
	suppress: "Suppress",
	suppressTip: "Take this memory out of search until a person restores it.",
	suppressTitle: "Suppress this memory?",
	suppressBody: "The memory leaves search until a person restores it.",
	restore: "Restore",
	restoreTip: "Bring this memory back into search, unverified.",
	restoreTitle: "Restore this memory?",
	restoreBody: "The memory comes back into search, unverified.",
	merge: (count: number): string => `Merge ${count} memories`,
	mergeTitle: "Merge these memories?",
	mergeTip:
		"Replace the selected memories with one new memory that keeps the evidence of each.",
	mergeBody: (count: number): string =>
		`One new memory replaces the ${count} selected memories and keeps the evidence of each.`,
	mergeText: "Text of the merged memory",
	mergePlaceholder: "One sentence that states the shared claim",
	mergeChosen: "Memories to merge",
	synthesize: "Write the text with an agent",
	synthesizeTip:
		"An agent reads these memories, checks each claim against the code, and writes the merged text.",
	synthesizing: "The agent is reading the memories and the code...",
	synthesisFailed: "The agent could not write the text.",
	claimsFound: (count: number): string =>
		`The agent found ${count} separate claims. Merge each claim on its own.`,
	claimChoice: (count: number): string => `Use this text for ${count} memories`,
	select: "Select to merge",
	supersedes: (id: string): string => `Supersedes ${id}`,
	basis: (basis: string): string => `Evidence: ${basis}`,
	duplicates: (ids: readonly string[]): string => `Merges ${ids.join(", ")}`,
	tabs: {
		all: "All",
		conflicting: "Conflicting",
		unverified: "Unverified",
		verified: "Verified",
		suppressed: "Suppressed",
		superseded: "Superseded",
		merges: "Suggested merges",
	},
	tabTips: {
		all: undefined,
		conflicting:
			"Verified memories that a newer memory replaces, while the newer memory is not verified yet.",
		unverified: "Memories that no evidence supports yet.",
		verified:
			"Memories that evidence supports. A vote for a memory is evidence.",
		suppressed:
			"Memories that a person or workcell took out of search. A restore brings them back.",
		superseded: "Memories that a newer memory replaced.",
		merges: undefined,
	},
	/** The heads of the table that a copy of the selected memories gives. */
	copyColumns: ["Id", "Kind", "State", "Votes", "Memory"],
	repos: "Repos",
	filterRepos: "Filter repos",
	hasConflicts: "Has conflicts",
	sortRepos: "Sort repos",
	sorts: {
		attention: "Attention first",
		size: "Largest first",
		name: "A to Z",
	},
	repoCount: (shown: number, all: number): string => `${shown} of ${all} repos`,
	noRepoMatch: "No repo matches.",
	conflictCount: (count: number): string => `${count} conflicting`,
	memoryCount: (count: number): string =>
		count === 1 ? "1 memory" : `${count} memories`,
	search: "Search memory text",
	allKinds: "All kinds",
	noMatch: "No memory matches.",
	bulkVoteForTip: "Vote that each selected memory is right.",
	bulkVoteAgainstTip: "Vote that each selected memory is wrong.",
	bulkSuppress: (count: number): string => `Suppress ${count}`,
	bulkSuppressTip:
		"Take each selected memory out of search until a person restores it.",
	bulkSuppressTitle: (count: number): string => `Suppress ${count} memories?`,
	bulkSuppressBody: "The memories leave search until a person restores them.",
	bulkRestore: (count: number): string => `Restore ${count}`,
	bulkRestoreTip:
		"Bring each selected suppressed memory back into search, unverified.",
	bulkRestoreTitle: (count: number): string => `Restore ${count} memories?`,
	bulkRestoreBody: "The memories come back into search, unverified.",
	bulkFailed: (failed: number, total: number): string =>
		`${failed} of ${total} memories did not reach the factory.`,
	selectAllTip: "Select every memory that matches, on every page.",
	selectAllFailed: "The factory did not give every memory.",
	addMore: "Add more with Ctrl click or Shift click.",
	findMerges: "Find suggested merges",
	findAgain: "Check again",
	findMergesTip:
		"Run the workcell duplicate check, with no agent, to group the memories that hold one claim.",
	checking: "Workcell checks the memories of the repo.",
	reading: "Workcell reads the memories of the repo.",
	checked: (checked: number, total: number): string =>
		`Workcell checked ${checked.toLocaleString()} of ${total.toLocaleString()} memories.`,
	checkProgress: "Memory check progress",
	reviewFailed: "The memory check did not reach the factory.",
	checkFailed: (error: string): string => `The memory check failed: ${error}`,
	noReview: "Run the checks to find the memories that hold one claim.",
	noMerges: "The checks find no memories in search that hold one claim.",
	group: (count: number): string => `${count} memories hold one claim`,
	selectGroup: "Select group",
	selectGroupTip:
		"Add each memory of this group to the selection, to merge them or act on them together.",
} as const;
