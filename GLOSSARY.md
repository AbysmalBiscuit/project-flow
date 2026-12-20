# Project Flow

Project Flow shows how Lev's projects and tickets progress, across GitHub and Linear, in one place. It shows what is done, what moves, what is blocked, and what waits on Lev.

## Language

### Work

**Project**:
A body of work that Project Flow tracks: a Linear project, a GitHub project, or a GitHub repo whose tickets are in no GitHub project.
_Avoid_: Board, repo (when a project is meant), GitLab project (when a Project Flow project is meant)

**Found project**:
A project that Project Flow finds from tracker membership or from a local checkout. Settings lists each found project. Project Flow polls a found project only when it is a tracked project. On Linear, Lev is a member or the lead. On GitHub, Lev owns the project, or he owns or collaborates on the repo.
_Avoid_: Discovered project, membership project

**Tracked project**:
A project that the configuration names in its tracked list. Project Flow sends ticket, PR and branch requests only for tracked projects. Only tracked projects show on the overview.
_Avoid_: Hidden project, watched project

**Pinned project**:
A tracked project that the configuration names in its `pinnedProjects` list. The overview shows each pinned project before the other projects. The overview sort orders the projects in each group.
_Avoid_: Starred project, favourite project

**Ticket**:
One unit of tracked work: a GitHub issue or a Linear issue.
_Avoid_: Issue, task, item

**PR**:
A request on a forge to merge one branch into another. Project Flow uses this term for a GitHub pull request, a GitLab merge request and a Forgejo pull request.
_Avoid_: Merge request, MR

**Link word**:
A word in a PR body that links the PR to a ticket, such as `Closes` or `Refs`. The tracker of the ticket decides what the word does. A closing word, such as `Closes`, `Fixes` or `Completes`, makes the PR close the ticket. A reference word, such as Linear's `Refs` or `Part of`, only references the ticket.
_Avoid_: Magic word, keyword

**Closing PR**:
A PR that closes a ticket, through a closing word, a tracker attachment, or its branch name. Only a closing PR sets the state of its ticket. A reference word for the ticket in the PR body overrides the attachment and the branch name.

**Unlinked PR**:
An open PR that links to no ticket through a link word, a tracker attachment, or its branch name. The board, the graph and the table show each unlinked PR as a card in the "Unlinked PRs" group. The card shows the PR number, the title and the link. The review cycle sets its state: In progress for a draft, In review, or Awaiting merge. The card sits in the lane of that state, and the Ticket filter applies to it as to a ticket.
_Avoid_: Orphan PR, loose PR

**Tracker**:
The external system that owns a ticket, such as GitHub, GitLab or Linear. It holds the ticket's status, labels, parent ticket and blocker links.
_Avoid_: Source, provider, tool

**Forge**:
The external system that hosts the git refs and PRs of a repo, such as GitHub, GitLab or Forgejo. It holds the branches, the reviews, the checks and the merge state. A ticket's tracker and its repo's forge can be different systems.
_Avoid_: Code host, git provider

**Declared host**:
A self-hosted forge host that the `hosts` list of the configuration names, with its forge kind and the env var of its token. github.com and gitlab.com need no declaration, so a configuration cannot declare them.
_Avoid_: Custom host, enterprise host

### Grouping

**Parent ticket**:
A ticket that other tickets sit under in the tracker. A parent ticket is outside when the project's tickets do not include it. Forgejo has no sub-tickets, so a task list item such as `- [ ] #12` in the body of a Forgejo ticket makes that ticket the parent ticket of #12 in the same repo. The first ticket that lists #12 is its parent ticket.
_Avoid_: Epic (when a parent ticket is meant), parent issue

**Sub-ticket**:
A ticket that sits under a parent ticket.
_Avoid_: Child, child ticket, subtask, sub-issue

**Workstream**:
The top group in a project map: on GitHub the root epic, else the milestone, else the top parent ticket; on Linear the project milestone. On GitHub, a top parent ticket with no workstream and an outside parent ticket takes the outside parent ticket as its workstream. That workstream group shows the outside parent ticket as a dashed outside card, with its title, state and link. A top parent ticket with no workstream takes the most common workstream in its tree of sub-tickets. Another ticket with no workstream takes the workstream of its top parent ticket.
_Avoid_: Area, epic, feature area

**Theme**:
The group inside a workstream: the epic or top parent ticket, else the scope in the ticket title (`feat(ux): ...`).
_Avoid_: Category, scope group

**Parent ticket frame**:
The box around the sub-tickets of a parent ticket on the project graph, when the graph groups by workstream or theme. The parent ticket card heads the frame. The frame keeps its done sub-tickets, also without a blocker link. The Ticket filter still hides them, as on the board. A parent ticket that a filter hides still heads the frame of its shown sub-tickets. A group that holds a sub-ticket of a parent ticket from another group heads its frame with a copy of the parent ticket card. An outside parent ticket heads the frame of its sub-tickets as a dashed outside card, with its title and state. The frame of an outside parent ticket has a dashed border, with the same dash as the outside card. The frame of a local parent ticket has a solid border.
_Avoid_: Parent box, epic frame

### State

**Category**:
One of the fixed places of a ticket in its workflow: backlog, in progress, in review, awaiting merge, done or dropped. The tracker status sets the category. GitHub evidence and workcell evidence move it forward. The domain rules read only the category. Issue #97 holds the operating rules.
_Avoid_: Status type

**State**:
A place in the user's workflow, with a label and a colour. The configuration file holds the states in board order. Each state holds one or more categories. A state mapping or the ticket's category puts each ticket in one state.
_Avoid_: Status (when the state is meant), column

**State mapping**:
The link from a tracker status or a label of one board to a state. Settings edits it.
_Avoid_: Lane mapping (when a state is meant)

**State colour**:
The colour that draws one state on the board, the cards, the graphs, the legend and the side panel. Both themes use it. The first state of a category gives the colour of that category. Settings edits it.
_Avoid_: Status colour, lane colour

**Lane**:
The place of one state on a project board. Each state has one lane, in the order of the states.
_Avoid_: Column, status column

**Blocked**:
A flag on a ticket in any state. The ticket has at least one open blocker. The ticket stays in the lane of its state.
_Avoid_: Blocked state

**Stale status**:
The tracker status when that status lags the state.
_Avoid_: Stale, out of date, wrong status

**Run failed**:
A workcell run that failed, or whose progress comment is older than two hours. The ticket drops the evidence that the run gave: a live run, a started todo and a pushed branch. Evidence from PRs still moves the ticket forward, so an open PR can set In progress, In review or Awaiting merge. With no such PR, the ticket returns to the lane of its tracker status.
_Avoid_: Failed, error

**Done**:
A ticket the tracker closed as completed, or whose merged PR closes it.

**Dropped**:
A closed ticket that was cancelled or closed as not planned.
_Avoid_: Cancelled (when a ticket is meant), won't do

**In progress**:
An open ticket in started work. The tracker status can set it. A live run, a pushed branch, a started todo, or a draft PR can set it. The least advanced open PR decides.
_Avoid_: Started, active

**In review**:
An open ticket in a review that has begun and has not finished. The tracker status or an open PR out of draft sets it. The least advanced open PR decides.
_Avoid_: Under review, PR open

**Awaiting merge**:
An open ticket whose every open PR has finished its review cycle and waits for a human to merge it. The CI of each open PR passes or has no checks, on every forge. Failing or pending CI keeps the ticket In review. Auto-merge is off, or auto-merge is set to ask. A ticket stays In review until its PR merges when its reviews are done and auto-merge is on. The workcell `merge_auto` setting applies only to a PR that a workcell run opened. A factory run reports such a PR, or a workcell progress comment names it.
_Avoid_: Ready, pending merge, mergeable

**Backlog**:
An open ticket that has not moved forward from its tracker status, and whose tracker status is the start of the workflow.
_Avoid_: Todo, not started

**Blocker**:
An open ticket that another ticket depends on.

**Cross-project blocker**:
A blocker that belongs to a different project than the ticket it blocks.
_Avoid_: External blocker, outside dependency

### Focus

**Chain**:
A ticket and every ticket upstream or downstream of it through blocker links. On the overview, a chain is a project and every project upstream or downstream of it through cross-project blockers.
_Avoid_: Path, lineage, dependency tree

**Focus set**:
The tickets or projects that Lev selects with Shift-click or a double-click. The view shows the chain of each one at full strength and fades the rest. An empty focus set ends focus mode.
_Avoid_: Selection, highlight

**Preview**:
The chain of the ticket or project under the pointer. The preview starts after the pointer stays for a short delay. The preview ends when the pointer leaves or when the focus set changes.
_Avoid_: Hover focus, peek

### Review

**Review cycle**:
The automated review a PR gets before a human merges it: the review rounds of a workcell run, else the passes of the expected bots.
_Avoid_: Bot review, review loop

**Expected bot**:
A review bot that a repo's PRs normally get, as found in the repo's recent PRs or set in the config.
_Avoid_: Reviewer, required check

**Merge**:
Lev merges an awaiting-merge PR from Project Flow through the PR's forge. Project Flow refuses while a check is pending or failed, or while the PR has an open Important Question.
_Avoid_: Approve (when the merge is meant), land

**Request changes**:
Lev sends a review with text to a PR through its forge, and the review asks for changes. The run or human that owns the PR acts on the text.
_Avoid_: Ask for changes, steer (when a review is meant)

**Workcell run**:
One run of the workcell manage flow on a ticket. The factory reports the run's status and stage. When the factory serves no event stream, the progress comment shows the stage.
_Avoid_: Job, session

### Factory

**Factory**:
A workcell daemon that Project Flow reads runs from, with the boxes it dispatches to. A personal factory is one daemon with no boxes. Project Flow can read several factories.
_Avoid_: Daemon, workcell daemon, fleet, server

**Hub**:
A factory daemon that takes runs and dispatches them to boxes. It knows the status of every run it dispatched.
_Avoid_: Server, controller, orchestrator

**Box**:
A machine in the factory that does the runs the hub dispatches to it. Only the box holds the full detail of its runs.
_Avoid_: Machine, worker, node (when the box is meant), build machine

**Box pool**:
The boxes of a hub, from its `GET /machines/pool` route. Each box has a state: awake, asleep, waking, stopping or unreachable. Each box also has its slots and the time of its last contact with the hub. The Factories tab shows a card for each box of the pool. An asleep or waking box shows its state and no host health.
_Avoid_: Machine pool, fleet

**Run stage**:
The step of the workcell flow that a run is in: a node of the run's graph.
_Avoid_: Phase, step, node (when the stage is meant)

**Child graph**:
The graph that a run stage calls. Project Flow takes its stages and edges from the workflow source of the run, so the run graph shows it as a frame. Each arrow of the caller stage enters the start stage of the frame and leaves its exit stage. A child graph can call another child graph. A stage is current while the event stream or a run agent reports that it runs, so each live branch of a fan-out is current.
_Avoid_: Subflow, nested workflow

**Run checkpoint**:
The snapshot that a box keeps of where a run is in its flow: the current stage, the completed stages, the retries and visits of each stage, and the run context. Each visit of a review stage is one review round. Project Flow reads it from `GET /runs/{id}/checkpoint` of the hub that reports the run, or else of its box.
_Avoid_: Run state, run detail

**Run usage**:
The input and output tokens, the cost, the time and the count of each tool of a run's agent turns. Project Flow gives it for each run stage and for the run. It reads it from `GET /runs/{id}/turns` of the factory that reports the run. A turn of a child graph counts toward the stage that calls the child graph.
_Avoid_: Run cost, spend

**Run artifact**:
A file that a run stage writes in its stage folder, such as its prompt or its response, or a value that the stage adds to the artifact store. A stage has one stage folder for each visit. Project Flow reads the run artifacts from `GET /runs/{id}/artifacts` of the hub that reports the run, or else of its box.
_Avoid_: Output, stage file

**Run sandbox**:
The place where a run does its work: the host of its box, its worktree, the branch and head of the worktree, the base branch of its PR, and the workspace state. The workspace state is clean, dirty, removed, or none before the run sets up a worktree. Project Flow reads the run sandbox from `GET /runs/{id}/sandbox` of the hub that reports the run, or else of its box.
_Avoid_: Workspace (when the whole sandbox is meant), environment

**Run files**:
The files that the branch of a run changed since it left its base, as a GitHub pull request shows them. Each file has its status, its line counts and its diff. Project Flow reads the run files from `GET /runs/{id}/files` of the hub that reports the run, or else of its box. The factory cannot read them after it removes the worktree of the run.
_Avoid_: Diff (when the whole list is meant)

**Workflow source**:
The text of the graph file that a run loaded, and of each child graph that it calls. The factory keeps the package that the run loaded, so a later edit of a graph file does not change the workflow source. Project Flow reads it from `GET /runs/{id}/source` of the hub that reports the run, or else of its box.
_Avoid_: Workflow file, DOT file

**Run settings**:
What a run was asked to do: its workflow package, the value of each package parameter, the harness, model and effort that each agent node starts on, and the options of its request. The factory leaves out each token and secret. Project Flow reads the run settings from `GET /runs/{id}/settings` of the hub that reports the run, or else of its box.
_Avoid_: Run config, settings (alone, which names the Settings page)

**Workflow package**:
The folder or archive that holds the graphs of a workflow and the files that they need. The factory keeps a copy of the package in the run folder, and the run reads only that copy.
_Avoid_: Bundle, workflow folder

**Package parameter**:
A graph attribute that a workflow package declares with a default. A repo can set its value for its runs, for example when to rebase or when to ask before a merge.
_Avoid_: Option, flag

**Agent node**:
A node of a workflow graph that starts an agent. The run settings give the harness, model and effort of each agent node.
_Avoid_: Agent step

**Run agent**:
The agent that works on one stage of a live run: its current tool, its last message and whether its turn runs or ended. Project Flow reads it from `GET /runs/{id}/workers` of the factory that reports the run, only while a view follows the run.
_Avoid_: Worker (when the agent is meant)

**Run thread**:
The talk with a run in time order: each ask of the run, each answer that Lev sends from Project Flow, and each steer that the factory reports delivered. Each message names its sender. Project Flow reads the open and answered asks from the factory, so the run thread keeps its asks and answers after a restart.
_Avoid_: Run chat, run log

**Stage transcript**:
The record of the agent of one run stage: each message of the agent, each tool call and each steer that reached the agent, in time order. The run thread holds the asks and answers of the run, and it is not part of the stage transcript. Project Flow reads it from `GET /runs/{id}/stages/{node_path}/transcript` of the hub that reports the run, or else of its box. Each read gives the entries after the `after` cursor, so a view of a live stage reads only the new entries. A read also tells when the stage has ended, and then the view stops its reads.
_Avoid_: Stage thread, stage chat, stage log

**Terminal tab**:
The tab of the run page that follows the stage transcript of the live stage of a run. It has a steer box for that stage until the stage ends. A run with no live stage shows the stage transcript of its last agent stage, with no steer box. It shows no pane screen and sends no raw keys.
_Avoid_: Console, shell

**Run context**:
The context values of a run now, such as its goal and the values that its stages reported. All stages of a run share one run context. The stage view shows it, because the factory serves no context for one stage. Project Flow reads it from the `context_values` of the run checkpoint.
_Avoid_: Stage context

**Stage pane**:
The pane beside the run graph that shows one run stage: its facts, its stage transcript and its context. The stage pane of a live stage also has a steer box for that stage.
_Avoid_: Details pane, stage drawer

**Run page**:
The page that shows all the detail of one workcell run, in tabs. The side panel of a ticket links to the run page of its run.
_Avoid_: Run view, run dashboard, run detail

**Resume**:
Lev continues a blocked or failed workcell run from its run checkpoint. The run keeps its id, its run thread and its run usage.
_Avoid_: Retry (when a whole run is meant), rerun

**Restart**:
Lev starts a new workcell run on the ticket of a blocked or failed run, from the first run stage. The new run names the run it restarted from. The restart cancels a blocked old run, and a failed old run stays as it was.
_Avoid_: Retry (when a whole run is meant), rerun, resume (when a restart is meant)

**Queued ticket**:
An open ticket that waits for a factory to start a run, and has no run that started after the request. A GitHub ticket is queued when it meets the ready label or the ready status of a factory. A Linear ticket is queued when it shows the workflow state and labels that a ready rule of its hub source maps to. That rule must not exclude the ticket. Any such rule queues the ticket, and a start writes the first. The configured ready status does not queue a Linear ticket. A queued ticket waits for a source claim: the hub claims it on its next source pass. A ticket that a factory claimed through `POST /runs` is not queued, even before its run shows. Its card, row and panel head show a grey "Queued" chip. A queued ticket has no run, so the run filter does not match it.
_Avoid_: Waiting ticket, queued run (when the ticket is meant)

**Runs list**:
The table of every workcell run that the factories report, with search and filters. Each row links to its run page. Each row shows the cost of the run from the usage totals in `GET /runs`, and Lev can sort the rows by start or by cost.
_Avoid_: Run log

**Run history**:
The copy of the runs that the factories report, which the store keeps. It also keeps the stages, turns, asks, verification record and retro of each run, its package version, and the size of its PR. Each run keeps its rows after the factory stops listing it, until Lev deletes the run. The next factory read fills it again after a lost store. It also keeps the host samples of the last 24 hours. Insight queries read it through views: `runs`, `stages`, `turns`, `asks`, `verdicts`, `retros`, `pulls` and `host_samples`.
_Avoid_: Runs list (when the stored rows are meant), run archive

**Insight query**:
One read-only SQL statement over the run history, which Lev runs on the Insights page. The route refuses a write and more than one statement, and cuts a large result at a row limit. A result of a label column and a number column shows as a bar chart.
_Avoid_: SQL query (when the Insights page is meant)

**Verification record**:
What a run proved before its merge, as its factory serves it: the Done-when verdicts, the review check lines, the gate outcomes and checks, and the CI proof of each round. The run history stores the record of each ended run once. The Verification tab shows the record of one run and the check rates across runs. The `verdicts` view holds each verdict of each stage. Its `final` column is 1 for the last verdicts of a round, so `WHERE final = 1` gives the counts of the tab.
_Avoid_: Verdict file, proof record
**Retro**:
How an ended run went, failed runs included, as its factory derives it from the run's records: the facts, the friction points, the time lost and the smoothness. The run history stores the retro of each ended run once. The Retros tab shows the retros of the last 30 days, and the `retros` view holds one row for each run with a stored retro.
_Avoid_: Post-mortem, retrospective (when the stored retro is meant)

**Friction point**:
One point where a run lost time or met an obstacle, such as a retry, a question, a resume or the failure that ended the run. Each friction point has a kind, a stage and the time it cost. The Retros tab groups the friction points across runs by kind and cause. The cause is the detail of the point, or its stage when the point has no detail.
_Avoid_: Incident, problem

**Smoothness**:
The level of a retro that a fixed rule of the factory sets: `smooth`, `bumpy`, `rough`, `stalled` or `failed`, from the best to the worst. The Retros tab filters the runs that went rough or worse.
_Avoid_: Score, health (when a run is meant)

**Memory**:
The layer of workcell that keeps what the runs and the people of one repo learn, and one record of that layer. Each memory has a kind and a state. The Memories tab reads the memories of each repo through the daemon API of its factory, and a person votes for or against a memory there.
_Avoid_: note, insight, observation

**Unverified memory**:
A memory that no evidence supports yet. Agents and distillation write unverified memories.
_Avoid_: draft, candidate

**Verified memory**:
A memory that evidence supports. A vote for a memory is evidence. "Verified" is a state of a memory only, and a verification record is not a memory.
_Avoid_: confirmed, approved

**Conflicting memory**:
A verified memory that a newer memory supersedes, while that newer memory is not yet verified. The Memories tab shows the conflicting memories of a repo under their own state tab.
_Avoid_: contested, disputed

**Supersede**:
A person or a run replaces a memory with a new memory, and gives the evidence that the old claim is wrong. A verified memory becomes conflicting, and any other memory becomes superseded. The new memory starts unverified.
_Avoid_: replace, overwrite, edit

**Undo**:
A person reverses a supersede. The new memory leaves search, and the old memory takes back its earlier state.
_Avoid_: revert, rollback

**Suppress**:
A person or workcell takes a memory out of search. Only a person restores a suppressed memory, and a restored memory is unverified again.
_Avoid_: mute, silence

**Memory merge**:
A person replaces two or more duplicate memories with one new memory. The new memory keeps the evidence of each duplicate, and each duplicate becomes superseded. Workcell merges only lessons that are in search.
_Avoid_: dedupe, combine

**Memories tab**:
The page that shows the memories of each repo that a factory run names, in three panes. The left pane lists the repos, with a filter and a sort. The middle pane shows the memories of the picked repo, with one tab for each state. The configuration file keeps the last tab. A person picks a memory to see its history in the right pane, and votes for or against it as Lev. The history of a memory also supersedes, undoes, suppresses and restores it. A person selects duplicate memories in the list to merge them, with a Ctrl click or a Shift click. A button or Ctrl+A selects every memory that matches the filters. Each correction asks for confirmation, and a refusal of the daemon shows its reason. A factory that does not serve memories shows as such, and the other repos keep working.
_Avoid_: Memory page, review screen

**Factories tab**:
The page that shows what each factory does now: the summary tiles, one card for each factory with its slots, heartbeat age and host health, the live runs, the runs that need attention, and the hub queue. Each panel names its data source. A factory that does not answer shows as such, and the other panels keep working.
_Avoid_: Fleet page, dashboard

**Package version**:
One workflow package at one content hash. The `workflow.started` event of a run gives the hash as `package.sha256`. Two runs of one package that loaded different graphs have different package versions.
_Avoid_: Package release, workflow version

**Workflows tab**:
The page that shows one table row for each package version, with its run count, merge rate, median duration, cost per run and last run. A search and filters narrow the rows. A factory that serves its package list also adds a row for each package version with no run. A picked row opens, under the table, the diagram, the stage statistics, the roles and the runs of that package version. The run history gives all its numbers. The diagram shows the entry graph and each child graph, with the border colour of each stage from its agent role. The graphs come from the factory that lists the package version, else from the latest run. The roles show only when a factory lists the package version: each role with its harness, model, stages and share of the turn cost.
_Avoid_: Packages page, workflow list

**Needs attention**:
The list of the Factories tab that holds each run that failed in the last 24 hours with no restart or later run, each stalled run, and each open ask of a live run. It lists runs, and Needs you lists tickets and PRs.
_Avoid_: Alerts

**Stalled run**:
A live run whose time in its current stage passes the p95 of that stage over the last 30 days of the run history, and is at least 10 minutes. The p95 comes from the completed visits of the stage. A stage that fewer than 10 runs completed in those 30 days has no stall rule. "Running now" marks a stalled run "past p95", and Needs attention lists it.
_Avoid_: Stuck run, timed-out run

**Heartbeat age**:
The time since the last good `GET /daemon` read of a factory.
_Avoid_: Uptime, last seen

**Host sample**:
One answer of the `GET /machine` route of a factory: the CPU load, the CPU busy and iowait percentages, the memory, the swap, the free space of each disk mount, and the uptime of its host. Project Flow reads a host sample of each factory every 15 seconds. The box pool of a hub also gives a host sample of each awake box, under the box name. The run history keeps the host samples of the last 24 hours, and the `host_samples` view holds one row for each sample.
_Avoid_: Host stats, metrics snapshot

**Host health**:
The meters of the card of each factory on the Factories tab, from its host samples, with a colour for each metric: green, amber or red. The last host sample gives the values, and a card shows no meters when that sample is older than one minute. The samples of the last hour give the load sparkline. A straight-line fit of the used space of each mount over the last 6 hours gives its time until full, or "no growth". The placement gate of a factory marks the load meter and turns the card amber at the gate. A card takes the colour of its worst metric and names that metric in a note.
_Avoid_: Box status, system health

**Placement gate**:
The 5-minute load average at which a factory stops taking new runs, set as `placementGate` of the factory in the configuration file. It marks the load meter of the host health.
_Avoid_: Load limit, threshold (when the gate is meant)

**Hub queue**:
The tickets that a hub source did not start on its last poll, in start order, with what each one waits on. Project Flow reads it from `GET /sources` of each hub, and the budget hold of each ticket from `GET /holds`.
_Avoid_: Queued runs

**Saved query**:
An insight query that Lev keeps with a name, in the list beside the Insights editor. Lev can open, change, rename and delete it. The store keeps saved queries as user data, so a refill of the run history does not remove them.
_Avoid_: Bookmark, favourite query

**Starting insight**:
A saved query that Project Flow adds to the store. Project Flow adds it once its tables and columns exist. A starting insight that Lev changes or deletes stays changed after a restart. The Insights page opens on the first saved query.
_Avoid_: Default query, example query

**Ticket filter**:
The project page menu that hides tickets by lane, age, needs you, blocker and assignee. It applies to the board, the graph and the table.
_Avoid_: Filter (when the run filter can be meant)

**Run filter**:
The project page menu that hides tickets by their factory runs. "With runs only" keeps the tickets with a run mark. Each run status, run result and factory that Lev checks keeps the tickets with a matching run. A ticket with several runs matches when one of its runs matches. With "Latest run only" on, only the latest run of each ticket can match: the run that its card shows.
_Avoid_: Factory filter

**Run result**:
What the work of an ended run came to: merged, PR open, no PR, failed or cancelled. Project Flow derives it from the run status and the PR that the run opened. The factory gives that PR in `GET /runs/{id}`. A merged PR wins over the run status. A live or queued run has no run result.
_Avoid_: Run status (when the result is meant)

**Factory feed**:
The run status and stages that Project Flow reads live from the factory. Project Flow follows the factory's event stream, `GET /events`, and polls `GET /runs` only when the factory serves no event stream. Where the factory feed and a progress comment differ, the factory feed wins.
_Avoid_: Daemon feed, live feed

### Attention

**Needs you**:
A ticket or PR that only Lev can move. Reasons include an open ask to Lev, awaiting merge, decide, or a Run failed. A need-human or need-engineer label with Lev as assignee also counts.
_Avoid_: Waits on you, waits on Lev, needs Lev

**Decide**:
The Needs you reason of an awaiting-merge ticket or PR that has an open Important Question. Lev must decide each open question before the merge. It replaces the awaiting merge reason, and its row shows the count of open questions.
_Avoid_: Blocked merge, needs answer

**Important Question**:
A question of a workcell run in the `### Important Questions` section of its PR body. Each question is a `<details>` block whose summary starts with its number. An entry with the same number in the `### Answers` section answers it, from Lev or from the run. A question with no such entry is open.
_Avoid_: PR question, review question

**Ask**:
A question that an agent posts on a ticket or PR with an ask marker, or that a workcell run asks through the factory. It stays open until a later comment, the progress comment or the factory answers it.
_Avoid_: Question, request, final report (when the ask is meant)

**PM Bot**:
The agent that answers asks before they reach Lev. A project with a PM Bot sends an unnamed ask to the PM Bot. A project with no PM Bot sends every ask to Lev.
_Avoid_: Senior, reviewer, PM

**Answered**:
A needs-you item that Lev replied to after its latest ask.

**Acknowledged**:
An answered item where an agent reacted to Lev's reply.
_Avoid_: Seen, read (when the acknowledged state is meant)

**Notification**:
An event the browser shows when a configured trigger fires: a new needs-you item, a new comment, or a cleared cross-project blocker.

**Inbox**:
The list of every notification Project Flow has raised.

**Read**:
A notification that Lev opened or marked read.
_Avoid_: Seen, acknowledged
