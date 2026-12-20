export const expertiseCopy = {
	subtitle:
		"Who knows which topic, who works with whom, and the assertions that wait for review.",
	source: "GET /expertise/graph",
	views: {
		people: "People",
		topics: "Topics",
		review: "Review",
	},
	reviewView: (count: number): string =>
		count === 0 ? "Review" : `Review (${count})`,
	notServed: "No reachable factory serves the expertise graph.",
	unreachable: "No factory answered the expertise graph read.",
	refused: (factory: string, reason: string): string =>
		`${factory} refused the expertise graph read: ${reason}`,
	noPeople: "The expertise graph has no person with a topic or a link yet.",
	noTopics: "The expertise graph has no topic with a person yet.",
	allTopLevel: "All top-level topics",
	topLevel: "Top-level topic",
	knows: "Knows",
	worksWith: "Works with",
	people: "People who know it",
	topicsUnder: "Topics under it",
	evidence: "Evidence",
	noKnown: "No live assertion names this person.",
	noLinks: "No interaction names this person.",
	noExperts: "No live assertion names this topic.",
	notInvolved: "Not involved",
	notInvolvedHint:
		"Pin that this person is not involved in the topic. Only they or an operator remove the pin.",
	confirmAssertion: "Confirm",
	confirmHint: (relation: string): string =>
		`Pin that this person ${relation} this topic, so that it scores 1 and does not decay.`,
	withdraw: "Withdraw",
	withdrawHint: "Withdraw this assertion from the graph.",
	evidenceCount: (count: number): string =>
		`${count} ${count === 1 ? "piece" : "pieces"} of evidence`,
	noAssertions: "No live assertion names this yet.",
	showAll: (count: number): string => `Show all ${count}`,
	showFewer: "Show fewer",
	addAssertion: "Pin a topic",
	relation: "Relation",
	topic: "Topic",
	pin: "Pin",
	left: "Left",
	refreshing: "Reading the graph from the factory. This can take a minute.",
	lastReadFailed: "The last read failed, so the tab shows the stored graph.",
	pinned: "Pinned",
	score: (score: number): string => `score ${score.toFixed(2)}`,
	interactions: (count: number, threads: number): string =>
		`${count} ${count === 1 ? "interaction" : "interactions"}, ${threads} shared ${threads === 1 ? "thread" : "threads"}`,
	batches: "Batches in review",
	noBatches: "No batch waits for review.",
	release: (count: number): string => `Release ${count}`,
	discard: (count: number): string => `Discard ${count}`,
	discardTitle: (count: number): string =>
		count === 1 ? "Discard this batch?" : `Discard ${count} batches?`,
	andMore: (names: readonly string[], more: number): string =>
		more === 0 ? names.join(", ") : `${names.join(", ")} and ${more} more`,
	applying: "Waiting for the factory. This can take some minutes.",
	refusedTopics: (topics: readonly string[]): string =>
		`The topic check refused ${topics.join(", ")}, so those assertions are withdrawn.`,
	discardBody:
		"The assertions of each batch become withdrawn, and no topic of the batch is written.",
	merges: "Topic merges",
	noMerges: "No merge proposal waits for a person.",
	searchMerges: "Search topic merges",
	noMergeMatch: "No merge proposal matches the search.",
	selectAllMergesTip: "Select every merge proposal that matches.",
	mergedTip:
		"A confirm removes this topic and moves its assertions to the topic in the Into column.",
	keptTip:
		"A confirm keeps this topic. The swap button keeps the other topic instead.",
	keepOther: "Keep the other topic",
	keepInstead: (topic: string): string => `Keep ${topic} instead`,
	swap: (count: number): string => `Swap ${count}`,
	swapTip: "Keep the other topic of each selected merge.",
	cannotSwap:
		"This factory cannot keep the other topic. Update workcell on the factory, or swap the topics back.",
	mergeCounts: (merged: number, kept: number): string =>
		`${merged} move, ${kept} stay`,
	mergeCountsTip:
		"A live assertion is a statement, with evidence, that links a person to a topic. Assertions in review do not count. The first number is for the topic on the left: a confirm moves them. The second number is for the topic in the Into column: they stay there.",
	similarityTip:
		"How close the two topics are in meaning: the cosine similarity of their text embeddings, calculated when the merge was proposed. 1.00 is the closest.",
	scoreTip:
		"The sum of the scores of the live assertions. A pinned assertion scores 1. Each other assertion scores less as its evidence gets older.",
	worksWithTip:
		"The number is the sum of the interactions of the two people. Each interaction counts less as it gets older.",
	minScoreTip:
		"Hides the people and the topics whose score is below this percentage of the highest score.",
	confirm: (count: number): string => `Confirm ${count}`,
	reject: (count: number): string => `Reject ${count}`,
	writeFailed: "The factory did not take the decision.",
	noAnswer: "The factory did not answer.",
	timedOut:
		"The factory did not answer in time. It may still apply the decision, so the tab reads the graph again.",
	notSent: "Not sent, because the factory did not answer the decision before.",
	noAuthor:
		"Set your Slack member ID in Settings, Factories, to correct the expertise graph.",
	noSlackId: (name: string): string =>
		`${name} has no Slack member ID in the graph, so the daemon cannot take a correction about them.`,
	filter: "Expertise filter",
	search: "Search people and topics",
	searchShort: "Search",
	relations: "Relations",
	teams: "Teams",
	groupBy: "Group by",
	group: { none: "None", team: "Team", topic: "Topic" },
	topicsShown: "Max topics shown",
	linksShown: "Max links per person",
	minScore: "Min expertise level (% of top)",
	withLeft: "Show people who left",
	showPeople: "Show people",
	noMatch: "Nothing matches the search and the filters.",
	legend: {
		people: "People graph",
		topics: "Topic graph",
		person: "Person",
		topic: "Topic",
		score: "Expertise score",
		summed: "Summed score",
		interact: "How much two people interact",
		parent: "Topic under its parent",
		knows: "Person knows the topic",
		team: "Ring colour: team",
	},
} as const;
