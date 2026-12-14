# Changelog

## [Unreleased]

### Added

- **New subthread** in a thread's context menu, and as a command bound to Cmd+Option+N (Ctrl+Alt+N off Mac) for the open thread, opens bb's new-thread composer filed under that thread. It starts from the parent's project, model, permission mode and environment; any of them can be changed before sending. Rebind it in Keyboard Settings.
- **Mute notifications** / **Unmute notifications** in a thread's context menu, when the Chime (Notifications & Sounds) plugin is installed. A muted thread and all of its descendants stop sending sounds, banners, and push notifications; a descendant shows **Muted by parent thread** instead.
- **`bb sidebar settle` waits for a working thread.** An idle thread settles at once. A working thread (an agent settling itself) settles when its turn ends, so its runtime is not stopped mid-turn; a failed turn or any manual shelf choice drops the waiting settle.
- **Sort under** in a thread's context menu files the thread under another project in this sidebar: its card label, project grouping, and project filter follow the choice. bb cannot move a thread between projects, so this helps when a thread's work moved to another checkout. Links still use the project bb created the thread in, and choosing that project again clears the placement.
- **Board.** Dragging the sidebar wider than bb's 460 px maximum turns it into a Kanban board; at 460 px or less the normal list returns, and double-clicking the resize handle switches between them. Opening a card keeps the board at its width, with the chat beside it. Every top-level thread is a card (settled ones in the last completed column for 14 days), and cards can also exist without a thread: clicking one opens a new chat in bb's main composer, seeded with the card, and the thread it starts is linked to the card. In **All projects**, columns every project in view has come first and project-specific ones follow. A failed board load (such as a 504 while bb connect reconnects) retries after 1, 2, 4… up to 30 seconds and when the window regains focus.
- **Linear sync for the board.** Link a project to a Linear team (optionally one Linear project, my issues or all) in **Settings > BB Sidebar > Board**, with the API key in `bb plugin config bb-sidebar set linearApiKey <key>`. Columns follow the team's workflow states; moving, creating, renaming, blocking, and nesting cards write to Linear first, and Linear changes are pulled every 20 seconds, with a full pass every 5 minutes. Threads whose branch names an issue (`tra-123-…`) are linked to its card.
- **Blockers and sub-items** from a card's context menu, the `board_set_relation` agent tool, or `bb sidebar board block | parent`. Blocked cards are drawn under their blocker; parents show sub-item progress.
- **A parent card waits for its sub-items.** Moving a card to a Done (completed) column is refused while any sub-item is not Done or Canceled, from the board, `bb sidebar board move` (exits 1), and `board_update_card` alike. The error names each open sub-item with its column and its thread (`@thread:…` or `no thread`). On the board it shows as a small toast with a close button: the summary, then one line per sub-item, cut to fit. A Linear card's sub-issues are read from Linear at that moment, so ones outside the board's sync scope count too. When the move came from the board UI, another thread, or the plugin itself, the card's own thread also gets the message, once per set of open sub-items. Moving to Canceled is never blocked; Linear changes pulled into the board are not checked.
- **Duplicates** follow Linear's "duplicate of" relation both ways: a duplicate folds into its main card (a ⧉ count that expands to the list) and shows on its own with "Duplicate of …" only when the main is filtered out. Mark one from the card menu (**Duplicate of…**, **Not a duplicate**, **Remove duplicate**), `board_set_relation` with `duplicateOf`, or `bb sidebar board duplicate`. A duplicate of a duplicate is filed under the main card.
- **Linear projects (epics) on cards.** A card shows its Linear project as a chip after its id. **Linear project…** in a Linear card's context menu puts it in one of the team's projects (active ones first) or takes it out; agents do the same with `linearProject` on `board_update_card` and `board_create_card`, and the CLI with `bb sidebar board project <cardRef> <project name|->`. `board show` and `board list` print `project=…`. A **Project** filter next to the assignee filter keeps cards of one project (or ones with none), and board search also matches project names. Project changes made in Linear arrive with the next sync.
- **Who is working on a card.** A card without a thread of its own whose parent (or any ancestor) has a thread shows **Handled in <thread>**; clicking it opens that thread, and **Start its own thread** in its menu opens a new chat for it instead. Open cards with neither show **Needs agent**. Threads are linked to cards from the header's Linear chip as well as by issue keys in branch names, and a thread is linked the moment it starts working.
- **Card pages.** Clicking a card without a thread opens its own page (`/plugins/bb-sidebar/card/<cardId>`) instead of bb's shared new-chat screen, so back and forward walk between cards and threads, and each card keeps its own draft. The page is bb's new-thread composer seeded with the card, with the card's Linear chip on the title bar. Sending starts the thread already linked to the card and its Linear issue. The card stays in its column: starting a thread, or a linked thread starting work, never moves it. Only the thread (with the board tools) or you move a card, so a card you park in Backlog stays there when its thread is woken by the board's notice of that move.
- **Child threads on board cards.** A card whose thread has children shows the same child badge as a list row (count, status dots, chevron); clicking it expands the child threads, with grandchild disclosures, under the card. Collapsed cards still show the active child and, with **Show children that need attention**, children that need you. Expansion is shared with the list view, and clicking a child row opens that thread.
- **Settle from the board.** Hovering a card whose thread can be settled shows the list's checkmark over its trailing glyphs; clicking it settles the thread (the card moves to the completed column like any settled thread). On touch screens the checkmark stays visible.
- **Archived threads leave the board.** A card without a Linear issue disappears once its thread is archived or deleted. A Linear card stays in its column but lets go of the thread: it no longer shows the thread's status, provider, children, or settle checkmark, reads **Needs agent**, and clicking it opens its card page to start a new thread. Unarchiving the thread relinks it (its link is remembered) the next time it works; links missed while the plugin was off are freed on the next full Linear pass.
- **Child cards on board cards.** A card with sub-items shows a done/total badge with a chevron beside the child thread badge; clicking it expands the sub-items under the card as indented rows with their column, Linear id, and thread status. Sub-items with sub-items of their own expand the same way, and clicking a row opens that card. A sub-item is drawn only under its parent while the parent (or any ancestor) is on the board; it gets its own place in its column when the parent is filtered out, in a hidden column, or not matched by a search. A child thread that is a sub-item's own thread is listed once, as that sub-item's row. A subthread the card's agent starts for a sub-item is linked to it when its first message names that sub-item ("You own Linear TRA-123 …"); only the parent card's own sub-items are matched.
- **Board search.** A search field on the board toolbar keeps only cards where every word typed starts a word in the Linear id, title, description, or thread title: "ant" finds "Anthropic", not "want" or "relevant". Searching stays within the assignee filter (with **My cards** it finds only your cards; pick **Everyone** to search all) but looks in every column, hidden ones included: a hidden column appears while it holds a match. Escape clears it.
- **Closed blockers stop blocking.** A blocker relation counts only while both cards are open: once the blocker (or the blocked card) is in a completed or canceled column, the card is no longer marked blocked, nested under it, or reported as blocked to agents. A card that is still holding others up shows **Blocking TRA-123 +n**; clicking it lists those cards, and clicking a row opens one.
- **Waiting on a machine.** A thread shows a yellow pulsing power icon instead of the working spinner (or instead of no icon) while its machine is resuming, while bb is reconnecting to it or waiting for it, and while it has queued messages behind a paused (suspending or suspended) devbox. This shows on board cards, sub-item rows, child rows, and the thread hover card, and list rows read **Resuming**. A sleeping devbox with nothing waiting on it shows nothing. The sidebar reads thread runtimes and machine lifecycles from bb every 5 seconds while the window is visible.
- **Stuck queues show as failed.** A thread that is not running (idle or failed) but still holds queued messages for 30 seconds while its machine is running shows the red failure icon on its card and rows, reads **Stuck** in list rows, and its hover card says "Stuck: queued messages are not starting". bb itself shows no status for this state. It clears as soon as the queue drains or the thread runs again. A queue holding only messages scheduled for later is a thread waiting on purpose and is never shown as stuck.
- **Linear card chip in the thread header (merged from the Linear Card plugin).** A thread's header shows the Linear card it works on, read from the board, so the chip and the board can no longer disagree; a project needs no setting for it. Clicking it opens the card (state, priority, project, assignee, description with its Linear attachments) with **Open in Linear**, **Change card**, and **Unlink**. Titles over 40 characters show a short AI label (Claude Haiku through the Account Pooler). In projects linked to Linear, the projects their card threads start in, and projects whose threads have worked on a Linear card, a thread without one shows **No Linear card**, which opens a picker of the board's Linear cards (mine and open by default, grouped by state, with search and a Linear-project filter); a card held by another chat can be moved here. A thread's link is remembered: unlinking keeps branch and first-message detection from linking it again, and an archived thread relinks its own card when it works again. The Linear Card plugin's links and unlinks on open threads are imported on the first full Linear pass; disable that plugin. A thread without a card is linked by its branch, a sub-item its first message names (for a card agent's subthread), or the issue on its first message's first line, in any project, so work on a trace-frontend issue that runs in the trace-backend repo still lands on its card.
- **Edit a card from its Linear chip.** In the card dialog, status, priority, and assignee are buttons: each opens a picker (the project's columns, Linear's priorities, or the issue team's active members, with a filter field for long lists) and writes the choice to Linear through the board, like a drag or `board_update_card`; a refused move (open sub-items) shows its error in the dialog. The dialog also lists the issue's Linear labels and has a close button. **Open in Linear** is a link: a plain click follows bb's link preference, and Cmd/Ctrl-click opens Linear in a new tab of your own browser.
- **Card threads get their own worktree.** Threads started from a card page now default to a git worktree from the project's default branch, like bb's own compose screen, instead of the shared project checkout, where two card threads failed with "Workspace is being prepared by another thread".
- **Copy thread link** in a card's context menu copies the link to the thread the card opens (its own thread, or the thread handling it), through bb's own Copy link action like the list's **Copy > Copy thread link**. Cards without a thread don't show it.
- **Mark read** / **Mark unread** in a card's context menu toggles the read state of the card's own thread through bb's own read action, like the list's menu item. Cards without a thread of their own don't show it.
- **Agent instructions per board.** A thread that works a board's cards now gets the board's instructions with its system prompt: find or claim its card (`board_link_card` when the task names another issue), move it out of a backlog or todo column to the start column (In Progress) as soon as it begins, before the work itself, and keep it current as the work moves; the board's columns, start column, and shipped columns are listed. Each project's board adds its own workflow text (which column a pull request, a merge, or a release moves the card to) in **Edit > Agent instructions**, or `bb sidebar board instructions <projectId> [on|off|default] [--text <workflow>|-]`, which also prints what a new thread there is told. On by default for Linear-linked boards, off for local ones. The instructions reach threads in the board's project, in the project its card threads start in, and in any project whose threads have linked its cards; a thread gets them when its agent session starts.
- **Which card threads need you.** An idle thread on a card still in flight (a started column, or on a Linear board a completed column before the shipped one, such as Production) gets a trailing glyph from what it waits on. The **green dot** now means it needs you: a pending question or approval, a failed turn, the agent said so, or nothing will wake it (stalled). An **hourglass** means something else will wake it: a scheduled or queued message (the tooltip gives the time), a PR watch, a child thread or background agent still working, or an outside event the agent named. It is blue, breathing like the working glyph, for the first 24 hours of the wait, yellow from 24 to 48 hours, and the red circle-x after 48 hours, when the card also sorts with the ones that need you; the wait restarts whenever the thread runs. Hovering shows the reason and how long it has waited. A question, a failure or a queue problem keeps its own glyph. Agents record their wait with the new `board_set_waiting` tool (`on: "user" | "event"`, with a reason), which counts only for the turn it is made in, and the board's agent instructions tell them never to end a turn with an open card and nothing to wake them. A thread whose turn ends stalled is told so once per column: close the card if the work is live and checked, schedule its next check, or say it needs you. Outside services that wake threads register them with `bb sidebar board watches <source> <json>` (the set is replaced each time; `[]` clears it), and `bb sidebar board waits [--all]` lists every verdict, needs-you and stalled first. Only boards with agent instructions on (Linear-linked boards by default) judge and nudge; verdicts refresh every 5 minutes as well as at each turn end.
- **Sort by priority**: Board order, Priority (urgent first, no priority last), or Not running first, then priority (cards whose thread is idle with nothing to wake it, or that have no thread, above running ones, each group by priority) beside the board filters; a thread waiting on a scheduled message, a PR watch, a child thread or another outside event sorts with the running ones. Blocked cards still sit under their blocker. A card moves down when its thread starts running and back up when its turn ends; opening a card does not move it.
- **Board filters.** Filter by assignee (My cards, the default; Everyone; Unassigned; or one person) and choose which columns show. Cards without a Linear issue count as yours. Linear's **Blocked** column starts hidden, since blocker relations already show what is blocked. Both choices are saved per browser. Cards created on the board are assigned to the Linear key's owner.
- **Move board columns.** Drag a column by its header and drop it on either side of another column. With one project on the board the new order is that project's, the same order **Settings > BB Sidebar > Board** edits: a Linear-linked project keeps it across syncs. With several projects (**All projects**) each project orders its own columns, so the merged view's order is saved per browser instead; a column it has not placed yet stays after the column it used to follow.
- **Pinned projects first on the board.** With several projects on the board (no project or more than one selected), every column lists the cards of the projects pinned above the list first, in pin order, then the other projects' cards. Within each group the board's sort (board order or priority) still applies. Pinning, unpinning, or dragging a pin to reorder it rearranges the board at once.
- **Pinned cards.** A card whose thread is a top-level thread shares that thread's sidebar pin: pinning the thread in the list pins its card on the board and the reverse, and pinned cards come first in their column in the sidebar's pin order, above the cards of pinned projects, with a pin glyph before their priority. A pinned card shows whatever the assignee and Linear project filters say, gets its own place when it is a sub-item or duplicate, and keeps a hidden column on the board with just its pinned cards; the search still applies. **Pin card** on a card without a thread (or with a child thread, which bb does not pin) pins it on the board only, saved in this browser. A blocked card nests under its blocker only when both are in the same group (one pin, the board pins of one project, one pinned project, or the rest); otherwise it keeps its place and still shows as blocked.
- **A linked card and its thread share one title.** Linking a thread to a Linear card renames the thread to the issue's title, and a thread started from a card starts with it. After that, renaming the thread renames the card and its Linear issue, and renaming the card (on the board, by an agent, or in Linear) renames the thread, within one 20-second sync. A local card made for a thread takes the thread's name.
- **`bb sidebar board …`** CLI and the agent tools `board_list_cards`, `board_get_card`, `board_create_card`, `board_update_card`, `board_set_relation`, `board_link_card`.
- **Agents claim existing cards.** `board_link_card` (e.g. `TRA-123`) makes a card the agent's own thread's card, so agents on machines where the `bb` CLI cannot reach the server (boxes.dev devboxes) can pick up an issue. It refuses a card another thread holds, and a thread that already holds a Linear card; the bare local card `"this"` makes for a thread without one is replaced.
- **Reorder Linear columns.** **Edit** in **Settings > BB Sidebar > Board** now opens for Linear-linked projects too, with up/down controls for the board's column order. The order survives syncs, states added in Linear later appear after it, and **Use Linear's order** goes back. A one-project board now reads in that order (and a local project's column order) even across categories; the merged **All projects** view still groups by category so the same stage lines up across projects.
- **Where card threads start.** **Edit > Card threads** in **Settings > BB Sidebar > Board**, or `bb sidebar board card-threads <projectId> <threadProjectId|default> [environmentProviderId|default]`, picks the bb project and environment (e.g. boxes.dev) a project's card page seeds its composer with, so Linear cards filed under one repo can start in a monorepo on a devbox. Default stays the card's project in a git worktree; the composer can still change both.
- **Move a Linear link to another project.** `bb sidebar board move-link <fromProjectId> <toProjectId>` hands a project's Linear link to an unlinked project: its columns, every Linear card with its thread link, and its column order, shipped columns and card-thread defaults. The target's own cards move onto the Linear columns by category; the source keeps its local cards on fresh local columns. Unlinking and relinking instead would leave the old cards filed under the old project.
- **Side chats show under the thread they came from.** bb's Side chat plugin keeps each side chat as a hidden thread, which bb's thread list and the sidebar left out. The sidebar now lists each side chat you have written in as a child of the thread it was opened from, named "Side chat - " and its title, or the message it replies to when it has none (a trailing "(fork)" is left off). The child list, its badge and the hover card's subthreads include it. Side chats nobody wrote in, and those of a settled thread, stay out. Settings → Child threads → "Show side chats as children" is on by default; off, the sidebar does not look them up. Opening one still opens the side chat as a full thread, and actions on the parent (such as Park children) include its side chats.
- **Cards worked outside bb threads.** A plugin whose agent works Linear cards elsewhere (such as auto-daniel, from Slack on its own sandboxes) reports it through the plugin-only RPC `board.v1.externalAgent` `{ identifier, agent, status: "working" | "waiting" | "failed" | null, url? }`; null clears it. The card then shows a robot where a thread's provider sits, titled **Handled by <agent>**, and the matching thread status beside it: the blue working pulse, the raised hand of a thread waiting for input, or the red circle-x of a failure. It no longer reads **Needs agent**, and a working card sorts with running ones. Clicking the robot opens the agent's link (e.g. its Slack thread). Reports are stored by the board, so they survive reloads.

### Changed

- **Questions lead Active.** In Recent activity, Waiting longest, and Date created, a thread waiting on you (a question, approval, or prompt, its own or a child's) moves to the top of Active, ahead of the mode's order, and goes back to its place once answered. bb moves neither the activity time nor the attention time when a question arrives, so these threads used to stay wherever their last turn had put them. Manual and Project order are unchanged.

- **New default settings.** A new install, and any install that has never saved its sidebar settings, now starts with shelves docked to the bottom, child threads listed newest first with their provider icons instead of colour circles, and project colors on with no stripes: project names are coloured and rows have no stripe. "Dock shelves to the bottom" is no longer marked experimental. "Settle quiet threads" is now off for new installs. An install that already had sidebar data keeps settling quiet threads, as with "Settle finished pull requests" when that became opt-in: the switch stays on until you turn it off, and saving any other setting keeps it on. Saved settings keep their values.

### Fixed

- **Board agent tool arguments are strict.** Unknown fields now return an error instead of being silently ignored, and `board_update_card` rejects calls that do not request a change.
- **No late "moved to Done" from the board.** A board notice to a working thread waits in bb's queue, and bb can hold it for days (a manual stop pauses the queue; an archived thread or offline machine never drains it). Delivered later, it announced a column the card had left: a thread unarchived after its card went back to In Progress was told "moved from QA to Done … This thread is archived now." The board now withdraws its queued notices to a thread when the card moves again, when the thread is archived, and when the card is linked to another thread. Before announcing a card in a shipped column or archiving its thread, it reads the issue from Linear and does neither unless Linear has it in a shipped state at that moment. Linear syncs of one project no longer overlap, so an older read cannot land after a newer one.
- **Board cards show their thread from another project.** With a project filter on, a card whose thread runs in a project outside the filter (a trace-frontend issue worked in a trace-backend thread) lost its working spinner, status, provider icon and settle checkmark, and a card without a Linear issue disappeared. The filter now only decides which threads without a card get one.
- **Clicking away closes the new-card form.** A press anywhere outside the form opened by a column's **+** now closes it and drops the draft, like Escape; before, only Escape or creating the card closed it. A card being saved finishes first.

## [0.3.12] - 2026-11-16

### Changed

- **Provider icons are drawn by bb.** The agent icon on cards, compact rows, child chips, hover cards and the parent chip in a child thread's header now comes from bb's own provider icon, so it matches bb's thread list: logos keep their light and dark tints, an installed provider without a logo shows its declared glyph (or bb's code icon) rather than a grey dot, and an icon a provider plugin registers for its agent shows in the sidebar too. A thread whose provider is no longer installed or enabled still shows a grey dot.
- **Moving a pinned thread saves straight to bb.** The new pinned order went through the sidebar's server, which only passed it on to bb. The sidebar now asks bb directly, so a move saves with one request instead of two, and the plugin's `reorderPinned` RPC method is gone. The order, the "Could not reorder pinned thread" message and the return to bb's order after a failure are unchanged.
- **Copy thread link is bb's own Copy link.** The item in the row menu's Copy submenu now runs the action behind Copy link in bb's thread menu, instead of building the address itself. The link is the same, including for threads in the Personal project, as are the "Thread link copied" and "Failed to copy thread link" messages. Copy branch and Copy thread ID are unchanged.
- **"Command" has its own colour.** A thread whose turn has ended but which still has a background command running shows "Command · 11m" in a neutral colour, with its terminal glyph to match: the theme's text colour in light, and in dark a near-white a step brighter than the text, so it stands out from the grey age on idle rows. Before, it used the blue of "Working". Blue now means the agent itself is taking a turn; "Working", "Monitoring", "Workflow", "Agent" and "Planning" keep it. The child badge on a parent row still counts a running command as working and stays blue.
- **One rule decides when a provider limit takes over a thread's status.** While a limit is showing, a thread that asks a question shows "Needs you" and a thread taking a turn shows "Working", on every surface; the limit and its Continue button show only otherwise. Before, a child row always showed the limit, with its Continue button, the hover card said "Limit reached" for a thread that was working, a compact row spelled out "Working · 5m" instead of its glyph, and a Parked, Snoozed or Settled row lost its restore button and its "Waiting" or wake label. The hover card still lists the limit's message and reset time.

### Fixed

- **A limit label no longer covers the thread title.** With Active grouped by project, a card's "Scheduled · 6:20pm" or "Limit reached" label took no width, so a long title ran underneath it. The label now takes its own width and the title is cut short before it. When the row's controls appear on hover, keyboard focus or touch, they take the label's place.
- **A thread waiting on its scheduled Continue stays snoozed.** A thread stopped by a provider limit goes to Snoozed until its scheduled Continue. When one of its children finished in the meantime, bb messaged the parent, that turn hit the same limit and failed, and the failure woke the snooze, so a thread with many children kept coming back to Active. Such a failure no longer wakes it. Any other failure, a question for you, or a failed Continue still does.
- **Error messages no longer start with "HTTP 500:".** When bb refused a change the sidebar asked of it directly, the message under the error said, for example, "HTTP 500: Pinned order changed on another device". Renaming a thread already left the status code out; moving a pinned thread, choosing which outcomes notify a parent, and the check before deleting a thread now do too. Every error message in the sidebar is now written the same way.
- **The Clean settled dialog shows the sidebar's focus ring.** Cancel, Done, Refresh preview and Clean resources showed the browser's default outline when reached with the keyboard; they now show the same thin ring as every other dialog button. The dialogs and the settings page now share one set of button styles, so the "Remove from BB" button on the settings page dims on hover like the dialog buttons instead of fading only its background, and a disabled dialog button shows the not-allowed cursor.
- **Screen readers read the "Settle quiet threads" switch by its title.** The switch on the settings page was still announced as "Settle inactive threads", its name before the setting was renamed. Each settings switch now takes its name from the title shown beside it.
- **The `bb sidebar` command and server messages name threads as the sidebar does.** A thread without a title is listed by bb's fallback title, or "Untitled thread" when it has none, in `bb sidebar list` (it said "Untitled"), in the "Cannot settle while … is working" message (it said "a thread"), in the list of pins that could not be restored after a failed settle (it gave the thread id), and in the Clean settled preview's thread titles and its "shares a workspace with …" note (they gave the thread id when there was no fallback title). `bb sidebar list --json` still reports the raw title.
- **The worktree group chevron matches the project group's.** The chevron on a worktree group header now turns smoothly when the group folds and lines up with the chevrons and glyphs on the other rows, about a pixel further left than before. A dragged worktree group also uses the same opaque background as a dragged project group or thread; with bb's own themes it already looked solid, so this shows only with a theme whose accent colour is translucent.
- **The hover card's status icon matches its text.** A thread that asks a question while bb also reports an unread failure showed the red failure icon next to the provider icon, though the card's status read "Needs you"; it now shows the question icon, as subthread rows in the card already did. Subthreads in the card now also follow the provider-limit rule above, so a limited subthread reads "Limit reached" or "Scheduled · 5pm" instead of "Idle".
- **The sidebar catches up after a dropped connection.** A thread settled, snoozed, parked or woken while bb's connection was down, from another window, the `bb sidebar` command or the automatic-settle check, stayed on its old shelf until the sidebar was opened again. The shelves, the inbox order, the sidebar settings the thread list applies, and the project lists on the settings page now reload when bb reconnects, as project colors already did. The settings page's own fields and the project icon list still do not.

## [0.3.11] - 2026-11-13

### Added

- **Waiting longest** in the Active sort picker puts the thread whose news has waited longest at the top. A thread joins the end when its turn finishes and then keeps its place: reading, renaming, or pinning it does not move it, unlike Recent activity.
- **Snooze from the command palette.** bb's command palette (Cmd+K; press Escape if it opens on thread search) lists "BB Sidebar: Snooze this thread" for 1 hour, 5 hours, this evening, tomorrow morning, and next week, plus "BB Sidebar: Unsnooze this thread", whenever a thread is in view ("this evening" only until 18:00). The times are the default snooze shortcuts, not the ones you configured. A snooze or wake runs through the row menu's action, with its toast and Undo, and a command the row menu would not offer says why instead: the thread is working, needs you, has a queued message, or another plugin marks it as running, or it is already snoozed. A child thread drawn inside its parent's row has no snooze of its own: Snooze names the parent to snooze instead, and Unsnooze names it when the parent is the one snoozed. Settings → Keyboard can bind each command to a key.

### Changed

- **Titles come from bb.** Regenerate title and the automatic naming of untitled threads now ask bb to generate the title, so they work with every AI service bb offers for thread titles, including services added by plugins such as OpenCode, and follow its Automatic order and fallback. bb writes the title from the thread's task, its latest messages and the agent's replies, in the task's language, instead of the sidebar's summary of the last three user messages, and may keep the current title when it still fits. The sidebar no longer runs its own bb cloud request or a hidden Codex helper. A rename made while bb is generating a title can be replaced by bb's title. Reported in [#36](https://github.com/yusuf8834/bb-sidebar/pull/36) by [@levkovalenko](https://github.com/levkovalenko).
- Requires bb 0.49.0 or later, and is built against plugin SDK 0.6.132, the version in bb 0.49.0. Version 0.3.10 is the last release for bb 0.48.
- **The Goal status is gone.** bb no longer reports goals, so the sidebar drops the Goal status label, its icon, and the goal count from the live work that keeps a thread from being parked or settled.
- **A thread another plugin marks as running can no longer be parked, snoozed or settled from the sidebar.** When another plugin's status on a row has the running tone, such as "Waiting for CI", the card hides its Snooze and Settle buttons and the row menu leaves out Snooze, Park thread and Settle, as for a thread that is working. On a Parked, Snoozed or Settled row the menu offers only the way back, an Undo that would shelve the thread again is refused with a message, and settling a parent is refused while any thread in its tree carries such a status. Archive stays available. Only the sidebar knows: automatic settle and `bb sidebar` still treat the thread by its own state.
- **A thread another plugin marks as running counts as working.** It moves to the Working shelf, is drawn on one line with the "compact working threads" display, and counts as working in its parent's child badge, which also keeps it in view while the parent's children are collapsed. An idle parent of such a child counts as a working tree ([#27](https://github.com/yusuf8834/bb-sidebar/pull/27) by [@febalist](https://github.com/febalist)).
- **A thread whose machine is disconnected, or that has not started yet, no longer counts as working.** It stays on the Active shelf instead of the Working shelf and keeps its full card with the "compact working threads" display. It still cannot be parked or settled, and its "Working" duration carries on when the machine reconnects.
- **A thread with an unsent draft shows what bb's own thread list shows.** A working thread with a draft that another plugin has marked, such as "Waiting for CI", shows that plugin's status instead of "Drafting". An unread thread that still has a background agent or command running shows "Drafting" with its duration when you leave a draft in it, instead of "Unread". A failed send still reads "Send failed" on the row, while its hover card now names the draft. A status this version of the sidebar does not know yet takes bb's draft status too, unless a message is waiting to send: then the row keeps reading "Queued".
- **With both automatic-settle rules off, the five-minute check no longer lists every thread.** The check, and the one when the sidebar opens, read every unarchived thread in bb even when neither rule was on and nothing could move. With both rules off they now skip that read unless a thread the sidebar settled for you is still on the Settled shelf, since such a thread can still return to Active when it is pinned or starts working. The first check after bb starts the sidebar, and the first after you change an automatic-settle option, still look at every thread, so turning a rule off still brings its threads back. Nothing moves differently in the sidebar.

### Removed

- **The child-threads chip in the thread header is gone.** The "N children" chip that the sidebar added next to an open thread's title, and the list it opened, duplicated what the sidebar already shows. A thread's children are listed inside its row in the sidebar: click the child badge on the row to expand them, with grandchildren and deeper threads behind each child's own disclosure. The hover card still lists a thread's direct subthreads. The parent chip, which takes an open child back to its parent, stays.

## [0.3.10] - 2026-11-12

### Added

- **Project colors without stripes.** "Show stripes in" under Project appearance has a new choice, "No stripes": project names stay colored, but no stripe is drawn on cards, rows or grouped projects.

### Changed

- **Settled threads are no longer checked for provider limits in the background.** Every 30 seconds, and after every burst of thread events, the sidebar looked up the limit state of every errored thread or thread with queued work, settled ones included, and on a long-used install nearly all of those are settled. Only threads off the Settled shelf are checked on that schedule now; a child counts as settled when its parent's row is. A settled thread is checked once when its hover card opens or when you open it, and its row shows the limit warning after that answer arrives, with the Continue control in place of the Un-settle button, for up to five minutes. Opening the card again within 30 seconds reuses the answer. Returning a thread to Active puts it back on the regular schedule. On a first start the sidebar now waits until it knows which threads are settled before it checks any; if that read fails, it tries again every 30 seconds.
- **Settled threads' workspaces are no longer scanned for open ports in the background.** Every 30 seconds the server listed every unarchived thread to find their workspaces and scanned all of them, though on a long-used install most belong only to settled threads. The sidebar now names the workspaces of threads off the Settled shelf, and the server scans only those, without listing threads. A workspace shared with a live thread is still scanned. A settled thread's own workspace is scanned when its hover card opens or when you open the thread, and its row shows the port icon after that answer arrives, for up to five minutes; stopping a port from that card scans it again at once. A listener in a workspace nested inside a scanned one, such as a worktree inside a checkout, now always stays with its own workspace instead of showing under the enclosing one when nothing else claimed it.
- **A thread the sidebar settled for you stays settled.** The five-minute check and the check when the sidebar opens now look only at threads that are not settled, and no longer ask GitHub about threads the sidebar settled itself. Before, every check looked their pull requests up again and could move a thread back to Active on its own, for example when its pull request was reopened or turned back into a draft. A settled thread now returns to Active when you return it, when it gets new activity, or when it is pinned, starts working, asks a question or has a message queued, as before. A thread settled because of its pull request or inactivity is looked at again after you change an automatic-settle option, and on the first check after bb starts the sidebar, so a rule you turned off still brings its threads back. If that check cannot finish, the next one runs it again, and a thread whose pull request GitHub PR Status could not report is checked again on each later pass until it answers. A parent whose own work is done now settles even when a settled child's pull request was reopened, since the child stays settled. Threads you settled yourself are unaffected.

### Fixed

- **A settled row's port icon goes away when Clean or the settle prompt closes its ports.** After you had opened a settled thread's hover card, closing its ports with "Clean resources" in the Settled shelf's Clean dialog, or with "Close ports" on the prompt that follows Settle, stopped the process but left the port icon on the row for up to five minutes, or until you opened the card again after 30 seconds. The icon now goes as soon as the ports are closed, and the sidebar checks those workspaces one more time a second later, so a process that did not exit gets its icon back. Only the workspaces whose ports were closed are checked. A thread whose workspace is shared with a live thread lost its icon only at the next 30-second check; that workspace is now checked a second after the prompt closes its ports too.
- **`bb sidebar list` puts a child thread on its parent's shelf, as the sidebar does.** The sidebar draws a child inside its parent's row, so a settled or snoozed parent takes its children with it, but `list` read each child's own row and could call one Active that the sidebar showed under Settled or Snoozed. This happened to children of a snoozed parent, since snoozing writes only the parent's row, and to children of trees settled before Settle covered whole trees. `list` now places every thread by the same rule as the sidebar, across projects before `--state`, the project filter and paging apply, and gives a child of a snoozed parent the parent's wake time. It also follows three more of the sidebar's rules: a pinned thread is Active unless you settled, snoozed or parked it yourself, a child's question brings its whole tree back to Active, and a thread snoozed until its scheduled Continue stays Snoozed even though bb counts that Continue as a queued message. `resume` on a child whose parent carries it now names that parent instead of reporting the child as already active.
- **Children of a settled thread are settled on the server too.** The sidebar draws a child inside its settled parent, but some children had no settled row of their own, so cleanup and `bb sidebar` counted them as Active, and a workspace they shared with the parent was never cleaned up. That happened to children of trees settled before Settle covered whole trees whose own row left them Active (a snooze that had run out, or an earlier Return to Active), and to children that were archived when their tree settled and came back from the archive later. On the first automatic-settle pass after updating, every quiet child inside a settled tree is settled with that tree, once; nothing moves in the sidebar. A child with a live snooze, a park, work running, a question waiting, or activity newer than the settle keeps its own row. A thread restored from the archive into a settled tree is now settled with it, along with its children, instead of counting as Active.
- **Project icons are found outside the usual root paths.** When none of the conventional paths has an icon, the sidebar now searches the project for `icon` and `logo` files the way the Homepage plugin does, so icons such as `apps/frontend/src/assets/img/favicon.ico`, `apps/web/public/favicons/apple-touch-icon.png` or `web/icons/Icon-512.png` show up instead of the letter tile. Only conventional filenames count, `node_modules`, `.git`, `dist`, `build` and `coverage` are skipped, and the matches are ranked by name, location, format and depth with the same scoring as Homepage. An image declared as `bb.branding.icon` or `bb.branding.logo.light` in the project's `package.json` is used before the conventional paths. An uploaded image or a path chosen in Settings still wins ([#31](https://github.com/yusuf8834/bb-sidebar/issues/31)).
- **Projects without an icon are checked once an hour, not every ten minutes.** The sidebar kept asking for a missing project icon on a backoff that settled at every ten minutes, and each request searched the project again. It now asks once an hour after bb says a project has no icon, and still retries quickly when bb is starting or a host is unreachable. Picking or uploading an icon in Settings shows it at once as before; an icon file newly added to a project shows within the hour, or on reload.
- **Open ports are checked every 30 seconds, not every 10.** The server already reuses a port scan for 30 seconds, so two of every three checks returned the same result. A port badge can now take up to about a minute to appear or go away, instead of about 40 seconds. Coming back to bb's window and stopping a port from the sidebar still check at once.
- **A thread whose automatic title failed gets another try.** The sidebar names an untitled thread automatically, but any failure used up its one attempt, including a brief bb cloud error or a title helper that timed out, and the thread stayed untitled until you regenerated the title yourself. A failure that can pass is now tried again when the thread next becomes active or idle, up to three attempts in all. A thread that already has a title, has no message text or is no longer available is still tried once.
- **The sidebar no longer keeps your Mac busy while threads work.** The working glyph, the activity glyphs for workflows, background agents and commands, plan mode and goals, and the "Working" shelf header now hold still, and the little typist in an empty Active plays for about four seconds and then rests. Any endless animation keeps Chromium redrawing bb's window at the display's refresh rate: on a 120 Hz MacBook Pro one 16px spinner kept bb and macOS's WindowServer near a full CPU core for as long as a thread worked, and a slower or stepped spin still cost about a third of that. A still spinner reads as frozen, so working threads now show a pulse in a box instead, in the same enclosed style as the failed and needs-you glyphs; the bare pulse stays the Active shelf's. It breathes gently, holding still most of the time the way T3 Code's status dot does, with every working row in step, which costs a few percent of a core instead of a full one; under reduced motion it holds still. The other glyphs keep their shapes and colours, and "Working · 5m" still shows how long a thread has run. Short-lived loading spinners still turn, and now hold still under reduced motion too ([get-bb/bb#7233](https://github.com/get-bb/bb/issues/7233)).
- **"Working · 5m" survives a reload.** The sidebar no longer clears its record of when each thread started working while bb is still loading the thread list, so a reload or a failed load no longer restarts every duration from zero.
- **A queued or failed send shows its glyph everywhere.** A child's row in the parent header's list and the thread's hover card drew nothing for a message waiting to send or one that failed to send; they now show bb's own glyph for it, as the card's "Queued" and "Send failed" labels already did.
- **Statuses bb adds later still show.** When bb reports a status this version of the sidebar does not know yet, the row now draws bb's own glyph and label for it, held still like the sidebar's own glyphs, instead of showing nothing until the sidebar catches up.
- **Project settings opens cleanly from the thread menu.** The item now links to bb's settings route, so bb's Home button leaves the settings page again instead of returning to it, and the thread's hover card no longer reopens in the window's top-left corner behind the settings page.

## [0.3.9] - 2026-11-08

### Fixed

- **Installing and updating from git works again.** 0.3.8 failed to install or update with `Could not resolve "cron-parser"`, because a package the server needs was listed only as a development dependency, which bb leaves out when it installs a plugin. Installs that stayed on 0.3.7 can update directly to this release ([#24](https://github.com/yusuf8834/bb-sidebar/issues/24)).

## [0.3.8] - 2026-11-07

### Added

- **`bb sidebar`** lets agents manage threads from the bb CLI: `list`, `snooze`, `unsnooze`, `settle`, `park`, `resume`, `pin`, and `parent`. Each command acts on the calling thread unless `--thread` names another, follows the same rules as the sidebar's menus, and adds nothing to an agent's prompt until the agent looks the command up. `list` shows each thread's shelf and pages with `--limit` and `--offset` under any filter; `--json` returns `{ threads, total, offset, nextOffset }`.
- **Provider-limit recovery.** A thread stopped by a usage limit keeps a warning in the sidebar with one click to send Continue 30 seconds after the limit resets. When the provider gives no reset time, you choose one. A scheduled Continue moves the thread to Snoozed until it is sent and can be cancelled from the row. Codex reset times are read from its limit message in the provider's timezone.
- Pinned projects can be reordered by dragging, or with Alt+Left/Right, and keep their order after a reload.
- A collapsed project or worktree group shows a small dot for each kind of news among its hidden threads: red for a failure, the "needs you" color for a question or approval, and green for finished work you have not read. Hovering the dots names the counts.

### Changed

- **Settle finished pull requests** replaces "Settle merged pull requests" and covers closed pull requests too, so turning it off stops all pull-request settling. Before, a thread whose pull request closed without merging was always settled. The option is off for new installs; existing installs keep their current choice. With it and inactivity settling both off, the sidebar no longer checks GitHub every five minutes.
- **Every project gets a header in the Project sort.** A project with one Active thread now shows the same collapsible project header as a project with several. Turn off "Group single-thread projects" in the Active sort picker to show such a thread as an ordinary card again; the choice is saved on this device.
- **Project sort keeps each project in place.** A project's position in Active no longer follows its top thread, so settling, snoozing or running a thread, or a project dropping to one thread, no longer moves the project. A project new to the view starts at the top. Dragging a project or a lone thread at the top level moves the project, saved on this device; it no longer rewrites the manual thread order.
- Titles in the hover card and its child-thread rows wrap to two lines instead of being cut off.
- **Opening a thread from the sidebar keeps its Full Screen.** Thread rows, child-thread rows, and the hover card's subthreads are now real links that bb opens, so a thread you left in Full Screen comes back that way. Cmd/Ctrl-click opens the thread in a split, and middle-click or Shift-click opens it in a new window or tab. Child-thread rows open with Enter; Space no longer opens them.
- Requires bb 0.48.0 or later, and is built against plugin SDK 0.6.94, the version in bb 0.48.0.

### Fixed

- **Delete counts every thread it removes.** The delete confirmation now asks bb which threads go with the thread, so its count includes archived child threads and threads bb deletes along with it, not just the children shown in the sidebar.

## [0.3.7] - 2026-10-23

### Added

- **Notify parent** in a child thread's context menu chooses which of its turn outcomes wake the parent thread: every outcome, only when stuck (failed, interrupted, or waiting on an answer), or off. Forks don't show it, because bb never reports a fork's outcomes to its parent.

### Changed

- Requires bb 0.47.0 or later. Pull request badges, the hover card's pull request list, and automatic settling now read pull request status from bb's bundled GitHub PR Status plugin.
- Jump shortcut hints (⌘1–9) come from bb, so they always match the row each shortcut opens and follow bb's styling and timing. Full cards, compact cards, and shelf rows also announce their jump key to screen readers while it is shown.
- Titles with mentions (threads, projects, sections, files) show the names bb resolves, with bb's mention chips, in rows, labels, the parent picker, the Clean dialog, and settle errors. Renaming still edits the stored title, so mentions survive a rename.
- Settling no longer lists every thread to check each one before stopping its runtime or closing its terminals; it looks up only that thread.

### Removed

- The in-list search view. bb moved thread search to its quick palette and no longer passes a query to thread list plugins, so this view could not appear.

### Fixed

- Automatic settling works again on bb 0.47. bb removed the pull request lookup the sidebar used, so every lookup failed and no thread with a workspace was settled, whether by a merged pull request or by inactivity. If GitHub PR Status is disabled or a machine is offline, those threads stay where they are rather than being settled without knowing whether a pull request is open.

## [0.3.6] - 2026-10-21

### Added

- Pin projects above the thread list for quick filtering. Click pins to add or remove projects from the selection; pins are saved on the device and stay synchronized with the project picker.
- An icon-only Reset action clears the project filter without removing pins. The filter summary names selected unpinned projects and shows a count for selected pinned projects.
- A Project icon only in compact cards setting hides project names in Active, Pinned, and Working compact cards, with the full name available on hover.

### Changed

- Project selection uses plain ticks, a multi-selection hint, and an accurate selection count. Unselected ticks and pin controls appear on row hover, with matching hover styling.
- Compact cards show provider icons and retain status or age when the parent itself is idle but its children are working.
- A child thread's question now counts as its parent's. The tree moves to Active, even while other threads in it are still working, and an idle parent no longer sits in Inactive. A snoozed parent wakes with the Woke marker, and a parked or settled one comes back to Active until the question is answered. While a child is waiting on you, the parent can't be parked, snoozed, or settled.
- The capsule on a child row that has children of its own takes the same status tint and glyph as the parent card's chip, and its tooltip counts what needs you. A question two levels down now shows on the row that holds it.

### Fixed

- Selecting or resetting projects keeps the picker at the full header width. The reset control no longer adds height to the header or shifts pinned projects down.

## [0.3.5] - 2026-10-19

### Fixed

- Toggling a shelf no longer makes other shelves jump and slide back. With shelves docked to the bottom, opening Snoozed left Settled in place instead of flickering it. In either layout, opening or closing Active, or a row changing height, no longer leaves the shelves below it to jump on the next toggle.

## [0.3.4] - 2026-10-19

### Fixed

- Expanding and collapsing shelves is faster, especially with many loaded Settled threads. Large changes skip per-row animations, list motion no longer animates height or polls idle rows, and toggling a shelf leaves unchanged rows alone.
- Thread menus build their actions and dialogs on first opening, reducing the work needed to expand a shelf. Existing actions, pagination, and selected-thread visibility are preserved.

## [0.3.3] - 2026-10-18

### Added

- Thread rows show statuses that other plugins set, such as a sandbox or drafts marker, the same way bb's own list does: bb's icon and color in place of a quieter status, with the thread's age beside it and the label in the hover card. Working, failed, needs-you, and send-failed statuses still take priority. Thanks @skillet07 (#20).

## [0.3.2] - 2026-10-17

### Added

- Compact all threads, a new Thread display choice in Sidebar layout that keeps every Pinned, Active, and Inactive thread on one line with its status, unread state, Woke marker, and children chip. Options keep pinned or woken threads as full cards. Thanks @dillonzq (#16) and @a-kras.
- Group by worktree, an option under the Project sort in the Active sort picker, off by default. Inside each project, root threads that share a bb worktree are grouped under its branch. Groups can be collapsed and reordered by drag or Alt+Arrow keys. Threads alone in their worktree, threads in the project checkout, and child threads stay as before. Thanks @s-KaiNet (#9).
- Snoozed, Parked, and Settled rows show the child-thread chip, and the chip expands their children, as on compact working rows. Settling a thread folds its children; expanding them again in Settled sticks.

### Fixed

- On touch devices, opening the project picker or selecting a project no longer focuses the filter field, so the on-screen keyboard stays down. Tap the field to search.
- On bb 0.46.1, Regenerate title reads the thread's earlier messages again instead of only the most recent ones.

### Changed

- The Compact working threads switch in Sidebar layout is now the Thread display choice: Full cards, Compact working threads, or Compact all threads. Your current choice carries over.
- The Active sort picker is now a menu with a check beside the current mode, so it can hold the Group by worktree option. Arrow keys move between modes, and Enter or a click closes it.
- On phones and tablets, sidebar lists no longer animate rows into place. The animation kept measuring every row even when nothing moved.
- Thread, project, and parent context menus use bb's menu text size and spacing.
- The settings page no longer has a row of section links at the top. Sections still follow each other on one page under their own headings.
- Thread hover cards show the model and reasoning effort on one line with bb's names, such as GPT 6.1 Sol Medium, instead of the raw model ID. Thanks @dillonzq.
- Built against bb 0.46.1 and plugin SDK 0.6.49. bb 0.46.0 remains supported.

## [0.3.1] - 2026-10-14

### Added

- Select several projects in the sidebar's searchable project picker. The selection applies to every shelf and thread search, with an All projects action to reset it.
- Project selections survive reloads independently in each window. Removed projects are cleared after the project list finishes loading.

### Changed

- Each selected project keeps its icon, and project names wrap onto additional lines instead of being truncated.
- The project picker stays open while selecting projects, with a Done button to close it. Filtered thread searches show that they are limited to the selected projects.

## [0.3.0] - 2026-10-13

### Added

- Optional project colors, disabled by default. Each project gets an automatic color based on its ID, with a custom color picker and reset control in Settings > Project appearance. Project groups share one continuous stripe; ungrouped rows have their own stripe.
- While project colors are enabled, all project names stay colored. Show stripes in full and collapsed mode, full mode only, or grouped projects only when sorting by Project.

### Changed

- Requires bb 0.46.0 or newer for the SDK thread actions API.
- Settings move to a new storage format the first time the sidebar starts after updating. Existing values carry over automatically.
- Grouped settings by sidebar layout, project appearance, thread behavior, child threads, and device. Section links jump to each group; project removal has its own management section at the bottom.
- Settling a parent also settles its descendants, and waits until the whole tree is idle. New or resumed child activity reopens its ancestors.
- The Settled Clean button is now labelled "Close terminals and ports of settled threads": it never archived anything.

### Fixed

- The thread header's parent chip now follows the child icon style setting, showing the parent's provider glyph when selected and its color disc when the provider is unknown.
- Sidebar notifications use BB's theme surfaces and button colors in dark and light mode.
- Delayed child events preserve newer Park and Snooze choices on their ancestors. Ancestor lookup failures no longer turn completed shelf moves into errors or skip automatic-settle cleanup.
- Queued Settle cleanup rechecks activity, shelf state, pins and parentage before releasing resources, including after terminal lookups. Hidden descendants are included in tree checks.
- Returning a parent to Active no longer adds permanent Active overrides to its descendants. Snapshot Undo ends after restoring the previous shelves, and failed Settle actions restore pins they removed.
- Settings save only edited fields and finish queued saves after leaving the page. Removed preview settings are discarded from the local cache.
- Project colors refresh after reconnecting, and removing a project clears its custom color.
- Undo after settling restores each child's previous shelf instead of marking every child explicitly Active. It preserves newer shelf choices and activity.
- Trying automatic-settle options no longer reopens manually settled, parked, or snoozed parents when an old child returns from automatic settling. Appearance changes do not trigger settling, and evaluations discard outdated settings before changing threads.
- Retained automatic title recovery for threads BB leaves unnamed, including first prompts shorter than five words. BB's [Codex stream fix](https://github.com/get-bb/bb/pull/4830) fixes completion handling but does not change that naming threshold. Successful BB titles, manual titles, and the selected AI title service are preserved.

## [0.2.34] - 2026-10-04

### Fixed

- Installing from the marketplace no longer fails with `Could not resolve "react-day-picker"`. Releases from 0.2.28 through 0.2.33 could not be installed fresh ([#7](https://github.com/yusuf8834/bb-sidebar/issues/7), reported by [@a-kras](https://github.com/a-kras)).

### Changed

- Settling a thread plays a short sweep across its card before the card moves. Reduced motion settles at once.
- The snooze control turns orange while its menu is open, on hover, and on keyboard focus.
- The message Active shows when every thread is working changes each time the scene appears, and never repeats the previous one.

## [0.2.33] - 2026-10-04

### Added

- A thread with an unsent message in its composer shows **Draft** in place of its age, or **Drafting** while it works, as bb's own sidebar does. Failures, questions, unread results, and queued messages still take precedence.
- With the Working shelf on, Active shows an animated scene when every thread is working.

## [0.2.32] - 2026-10-04

### Added

- A child thread in a different project from its parent shows that project's icon in the sidebar tree, and the project's name in the header's Children popover.
- Child threads at any depth can be dragged into the composer as a thread reference, or into the workspace to open a pane, like root threads. This also works from the Subthreads list in the hover card. Dragging keeps the child's parent ([#6](https://github.com/yusuf8834/bb-sidebar/pull/6) by [@a-kras](https://github.com/a-kras)).
- Thread trees show the full hierarchy, including great-grandchildren and deeper, and every level counts toward the parent card's status badge ([#6](https://github.com/yusuf8834/bb-sidebar/pull/6) by [@a-kras](https://github.com/a-kras)).

### Changed

- Dragging to reorder slides the other rows and project groups out of the way, and a row moves as soon as the pointer enters the next one. Reduced motion turns the animation off ([#6](https://github.com/yusuf8834/bb-sidebar/pull/6) by [@a-kras](https://github.com/a-kras)).
- With **Show children that need attention** on, collapsed shelves and projects keep a parent visible while one of its descendants needs attention ([#6](https://github.com/yusuf8834/bb-sidebar/pull/6) by [@a-kras](https://github.com/a-kras)).
- Child rows are more compact and line up under their parent's icon. The count and chevron disclosure is a larger pill ([#6](https://github.com/yusuf8834/bb-sidebar/pull/6) by [@a-kras](https://github.com/a-kras)).

### Fixed

- Pinned threads keep bb's global pin order when grouped by project, and reordering places a pin between the right neighbours ([#6](https://github.com/yusuf8834/bb-sidebar/pull/6) by [@a-kras](https://github.com/a-kras)).
- Only root threads can be pinned. Assigning a different parent unpins a thread; choosing None keeps it pinned ([#6](https://github.com/yusuf8834/bb-sidebar/pull/6) by [@a-kras](https://github.com/a-kras)).
- When a parent and child are in different projects, project filters and collapsed shelves keep the open thread or its nearest visible parent reachable ([#6](https://github.com/yusuf8834/bb-sidebar/pull/6) by [@a-kras](https://github.com/a-kras)).

### Contributors

- Thanks to [@a-kras](https://github.com/a-kras) for the pinning, reordering, drag-and-drop, and nested child-thread improvements in [#6](https://github.com/yusuf8834/bb-sidebar/pull/6).

## [0.2.31] - 2026-10-03

### Fixed

- Matched the development SDK to the stable BB build tools so the extension's SDK check passes in CI.

## [0.2.30] - 2026-10-03

### Fixed

- **Regenerate title** reuses the thread's workspace instead of creating a personal workspace that can stall during setup. Selecting Codex for thread titles now uses a lightweight Codex helper, including for threads running through a custom provider. Turning thread titles off disables regeneration.
- An unnamed thread gets one background title recovery attempt after BB's initial naming request. Recovery follows the selected AI title service, respects Off, and preserves successful or manually edited titles. Codex recovery allows up to 45 seconds for its helper to finish. Attempts are remembered across plugin reloads, with at most two running at once. This provides recovery while [BB's Codex stream issue](https://github.com/get-bb/bb/issues/4828) is investigated.
- Selecting **bb cloud** for sidebar title regeneration now sends the last three user messages to bb cloud through the public account RPC. Automatic tries services in BB's advertised order, with cloud first. Explicit selections keep the existing title on failure and never switch to another service. Unsupported services show an error.
- Pull-request lookups run only while their thread card is visible in the sidebar ([#5](https://github.com/yusuf8834/bb-sidebar/pull/5) by [@amrtawfik160](https://github.com/amrtawfik160)). Initial automatic-settle evaluation is preserved.

### Contributors

- Thanks to [@amrtawfik160](https://github.com/amrtawfik160) for finding that pull-request lookups for off-screen rows could delay other sidebar requests and contributing the fix in [#5](https://github.com/yusuf8834/bb-sidebar/pull/5).

## [0.2.29] - 2026-10-03

### Added

- **Clean** in the Settled header previews only live terminals and verified thread-owned listening ports before asking for confirmation. Threads with nothing to clean and zero counts stay out of the preview. Each listed thread has an Open button for inspection. Clean force-closes the listed terminals and sends graceful shutdown requests to listed port processes. Threads that return to Active or Working are skipped, as are resources in a workspace shared with another non-settled thread. The result lists completed, skipped, failed, and still-listening resources.
- **Dock shelves to the bottom (experimental)**, off by default in sidebar settings. Every shelf after Active (Working, Inactive, Snoozed, Parked, Settled) rests at the bottom of the sidebar, below the space Pinned and Active leave free, as in T3 Code. An open shelf that needs more room extends the list, and everything scrolls together.
- **Working shelf (experimental)**, off by default in sidebar settings. A thread that is working, or has work running under it (child threads, background agents, commands, workflows, goals), moves out of Active into a Working shelf right below it, shown as one line like the other shelves, whether or not **Compact working threads** is on. It returns to its place in Active when all of it is done, or as soon as it fails or needs you. Pinned threads stay pinned, and a thread that just woke from a snooze stays in Active.

### Changed

- The Working shelf's header spinner now turns while the shelf contains live work, and stays still when reduced motion is enabled.
- The thread list scrolls like T3 Code's sidebar: no scrollbar, and an edge fades out only where there is more to scroll, growing with the distance left. Scrolling the list no longer scrolls what is behind it.
- A compact working row stays compact until everything under it is done: its own turn, its background agents, commands and workflows, and any working child or grandchild. It used to unfold into a full card as soon as the parent's own turn ended. It still unfolds at once if the parent needs you or fails. While only its children run, the row shows its usual status or age, and the badge shows the children still working.
- A compact working row keeps its child threads folded, including children that need attention, until you expand them from its badge. Full cards still show those children while folded when **Show children that need attention** is on.

### Fixed

- Clean rechecks a thread before each terminal close and skips terminals in workspaces shared with Active or Working threads. It checks each terminal's own environment and host, even when the thread has moved. Workspace paths are resolved on the host before comparing them, including symlink aliases; unresolved paths block cleanup.
- Clean binds previewed ports to their workspace and process start time, preserves partial shutdown results, and retains preview inspection failures in its final report. Open stays disabled during cleanup and closes the mobile sidebar drawer when used.
- Live descendants remain classified as working even when their unread-success badge takes precedence. A thread requesting input stays in Active, compact Unpin controls remain clickable, and a rename in progress stays mounted while work finishes. If an attention, pin, or dock change interrupts a rename, its draft saves once and its shelf lock clears. Keyboard focus follows the thread or child control between shelves.
- Clean's result remains visible if its last Settled thread leaves the shelf while cleanup is running.
- Scroll-edge fades update when loading or search replaces the list contents.

## [0.2.28] - 2026-10-03

### Added

- **Compact working threads (experimental)**, off by default in sidebar settings. A thread with live work shows as one line, like a settled thread, ending in a small status icon and how long it has run (◌ 6m). It returns to a full card when it finishes, fails, or needs you. Folded rows still reorder, open their child threads, and keep the right-click menu.
- Snooze offers **Pick date & time…** below its shortcuts, in both the row's clock menu and the right-click menu. It opens a calendar and a time field, starting at tomorrow 9:00, and shows the exact wake time before you confirm. Past times and dates more than a year out cannot be picked.

### Changed

- The settings page is reorganised to match bb's own: Shelves, Snooze, Automatic settle, Child threads, Projects, This device, and Experimental. Changes save as you make them, so there is no Save button: the section you changed shows **Saving…** and then **Saved**, or **Not saved** if the save failed. An invalid value shows why and is not saved. The hours and days for the inactive shelf and automatic settle appear only while their switch is on, the snooze shortcuts show the menu they produce, and one project picker serves both the project icon and removing a project.
- The right-click menu lists thread actions as Pin, Snooze, Park thread, Settle.

## [0.2.27] - 2026-10-01

### Added

- A project without an icon shows a letter tile: its first letter on a colour picked from its name, so it looks the same on every machine. Common leading words such as `bb-` are skipped, so `bb-sidebar` shows **S**. The tile also shows while an icon is loading, in the hover card in place of the folder glyph, and in the Project icon settings preview.
- A row shows **Send failed** when a queued message could not be sent, and **Queued** when a message is waiting to send on an otherwise quiet thread, such as a scheduled send. These rows used to show only their age. A failed send also counts as failed in a parent's child summary.
- A pull request in GitHub's merge queue shows **In merge queue**.

### Changed

- Sorting Active by project gives a header only to projects with two or more Active threads. A project with one Active thread stays an ordinary card, so a list without repeated projects reads like manual order.
- Project groups and single cards follow your manual order, with each group drawn where its first thread sits. Dragging a project header, or pressing Alt+Up or Alt+Down on it, moves the whole group; threads inside a group reorder among themselves.
- Collapsing Active also hides the project headers, leaving only the open thread.
- Requires plugin SDK 0.6.5 or newer.

### Fixed

- Automatic settle no longer settles, or stops the runtime of, a thread that is still waiting on you or has live work: a question or approval, queued messages, a workflow, a background agent or command, plan mode, or a goal. It now uses the same rule as the sidebar's **Settle** action.
- Automatic settle no longer settles a thread that is still serving a port from its workspace, such as a dev server. Settling stops the thread's runtime, which also stops processes its agent left running, and some providers do not tell bb about them. A thread whose machine cannot be checked is left alone until the next pass.
- **Settle**, **Park**, and **Snooze** are no longer offered for a thread with a queued or failed message, or for an unread thread whose turn is still running. Settled, parked, and snoozed threads in either state return to Active.
- **Regenerate title** works again on current bb, which no longer exposes the inference model it read. It now generates the title with the thread's own agent and model, at low reasoning.

## [0.2.26] - 2026-09-29

### Added

- Holding Cmd (Ctrl off Mac) labels the first nine rows with bb's own shortcut hints, ⌘ 1 to ⌘ 9, in place of their status. They appear on the same hold delay as bb's hints and match the row each Cmd+digit shortcut opens.
- Each process in a hover card's **Workspace ports** list has a stop button. The first click arms it; a second click within four seconds stops the process.

### Changed

- The **Workspace ports** list in a hover card starts collapsed. Click its header to show the ports.

## [0.2.25] - 2026-09-28

### Changed

- Sorting Active by project now shows each project's name once, in a header with its icon and thread count, instead of on every card. Cards under a header are a line shorter: the title sits beside the status.

### Added

- Project headers collapse. The choice is remembered, and a collapsed project still shows the open thread.

## [0.2.24] - 2026-09-27

### Fixed

- A thread's hover card no longer lists pull requests from commands that only mention `gh pr create`, such as a search of another thread's log. Only commands that run it count.

## [0.2.23] - 2026-09-27

### Added

- Hover cards have a collapsible **Pull requests** section listing every pull request a thread opened with `gh pr create`, newest first, with each PR's title and status. Before, only the PR on the thread's current branch was shown. Status comes from `gh` on the thread's machine; without it, the list still shows PR numbers and links. In a shared project checkout, a thread lists only the PRs it opened, not the checkout branch's PR.

## [0.2.22] - 2026-09-27

### Added

- A **Child threads** settings section. **Sort** orders child threads by date created or last activity, ascending or descending, in the sidebar, the thread header popup, the parent's badge, and hover cards. **Child thread icon** shows a colour circle per thread (the default) or the agent's provider icon; with provider icons, the parent's badge shows each agent once. The defaults keep the previous look and oldest-first order ([#3](https://github.com/yusuf8834/bb-sidebar/pull/3) by [@a-kras](https://github.com/a-kras)).

### Improved

- The child-thread tree line sits under the parent's title, and child rows sit closer to it ([#3](https://github.com/yusuf8834/bb-sidebar/pull/3) by [@a-kras](https://github.com/a-kras)).

### Fixed

- A slow, older settings load arriving after a newer one no longer rolls the sidebar back to the previous settings ([#3](https://github.com/yusuf8834/bb-sidebar/pull/3) by [@a-kras](https://github.com/a-kras)).
- The thread header's child-thread popup stays inside the window and scrolls a long list instead of running off screen.

### Contributors

- Thanks to [@a-kras](https://github.com/a-kras) for designing and contributing the Child threads settings (sort order and provider icons), the tighter child-thread indent, and the settings-load race fix in [#3](https://github.com/yusuf8834/bb-sidebar/pull/3).

## [0.2.21] - 2026-09-23

### Added

- Show a spinner and "Loading threads…" while bb loads the thread list, instead of an empty list. It appears only if loading takes longer than 200 ms, so fast loads do not flicker.
- The delete confirmation now names the thread and its project, and says how many child threads go with it, so a right-click delete in a busy list cannot be mistaken for another thread. The sidebar owns this dialog and deletes through bb's SDK instead of opening bb's generic "Delete thread?" prompt.

### Fixed

- A project icon that failed to load once, for example while bb's host was still starting, no longer stays hidden until the sidebar reloads. The sidebar retries with backoff, and the server reports a read failure as temporary instead of caching it as "no icon".

## [0.2.20] - 2026-09-21

### Added

- Show every child-thread status in expanded rows: Failed, Needs you, Unread, Working or Monitoring with duration, Planning, Workflow, Agent, Command, Goal, Draft, and Drafting, using the same vocabulary as thread cards.
- Keep every child that reports a status visible while its section is collapsed, not only running ones. The "Show running children" setting is now "Show children that need attention"; its saved value carries over.

### Improved

- Child-thread rows size the status column to its label, so short statuses and ages leave more room for the title in a narrow sidebar.
- Search results give the title priority over a long project name in a narrow sidebar.
- The dark needs-you child row has a stronger tint and a leading amber edge.

### Fixed

- Status colours follow bb's theme instead of the OS colour scheme, so a dark bb on a light OS (or the reverse) no longer shows low-contrast statuses or a light needs-you band.
- On touch screens, Failed, Unread, and idle ages stay visible beside the snooze and settle actions instead of being hidden behind them.
- A woken thread shows "Woke" beside its current status in cards and search results instead of replacing it.

## [0.2.19] - 2026-09-19

### Added

- Support configurable snooze shortcuts for this evening, tomorrow morning, and next week, using local calendar times.

### Improved

- Sort parent-thread choices by recent activity in a single list.

### Fixed

- After parking or snoozing the open thread, select the first Pinned thread, then the first Active thread, or open the new-thread page when both sections are empty.

## [0.2.18] - 2026-09-19

### Improved

- Show one branch-name line in thread hover cards, using the worktree icon for worktrees and the branch icon for plain checkouts, matching the thread card.
- Add Park thread at the bottom of the snooze icon's menu.
- Reuse the section status icons for thread context-menu actions and Park thread in the snooze menu.

### Fixed

- Pinning a thread clears Settled, Snoozed, and Parked states. Settling, snoozing, or parking a thread removes its pin.

## [0.2.17] - 2026-09-18

### Added

- Add small rounded icons to Pinned, Active, Inactive, Snoozed, Parked, and Settled section headers.

### Improved

- Move Parked directly below Snoozed, before Settled.

### Fixed

- After settling the open thread, select the first Pinned thread, then the first Active thread in its current sort order, or open the new-thread page when both sections are empty.

## [0.2.16] - 2026-09-18

### Added

- Add a Parked section for threads waiting on others, with Resume, Undo, waiting age, and protection from automatic cleanup.
- Add a searchable Parent submenu for assigning or removing a thread's parent.
- Add expandable subthreads to thread hover cards.
- Offer to close thread-owned ports when settling a thread.

### Improved

- Improve drag-and-drop thread reordering and keyboard accessibility.

### Fixed

- Preserve inbox order across remounts and respect disabled inactivity settings.

## [0.2.15] - 2026-09-16

### Added

- Add Undo actions after settling, un-settling, and waking a snoozed thread.

### Removed

- Remove thread multi-selection and bulk actions.
- Remove project icon lookup through `t3.json`.

### Improved

- Shorten the README feature documentation.

## [0.2.14] - 2026-09-15

### Improved

- Add a green glow, gentle checkmark tilt, and five sparkles to the settle button, with light and dark styling, keyboard focus, and reduced-motion support.
- Keep the settle button's hit area fixed so hovering near a corner does not cause flickering.
- Remove the settle tooltip while preserving its accessible label.

## [0.2.12] - 2026-09-12

### Fixed

- Keep snooze, settle, and restore actions visible on touch devices, with parked thread labels and snooze countdowns beside the restore button ([#2](https://github.com/yusuf8834/bb-sidebar/pull/2) by [@banjerluke](https://github.com/banjerluke)).
- Group the unpin button with card actions, or with the status and Woke label when parking actions are unavailable.
- Keep the status visible when focusing Unpin on cards without parking actions.

### Contributors

- Thanks to [@banjerluke](https://github.com/banjerluke) for finding that row and card actions were unreachable on touch devices and contributing the fix in [#2](https://github.com/yusuf8834/bb-sidebar/pull/2).

## [0.2.11] - 2026-09-11

### Added

- Show monitoring runtimes as "Monitoring" on thread cards when BB reports that state.
- Added compact hover cards to main, child, grandchild, snoozed, and settled threads, showing project, machine, branch, provider, model, and reasoning details.
- Show project icons in hover cards when available, with a folder icon as fallback.

### Improved

- Moved thread details from the provider icon tooltip to the thread row, with support for keyboard focus.

## [0.2.10] - 2026-09-10

### Added

- Kept running child and grandchild threads visible while their child sections are collapsed. A new setting controls the behavior and is enabled by default.

### Improved

- Released thread runtimes when work is settled and closed only terminal sessions without user input, while preserving terminals the user interacted with.

## [0.2.9] - 2026-09-09

### Added

- Added a search row to the project scope card. Opening the scope picker puts the caret in a filter field above the list, so a long project list is reachable by typing, with arrow keys and Enter to pick a match.

## [0.2.8] - 2026-09-08

### Added

- Rolled child thread state up into the parent card's child badge. The badge now carries a glyph and tint for the most urgent child or grandchild: failed, needs you, done, or working, and its tooltip lists the counts.
- Highlighted the active child or grandchild row in the sidebar tree, the same way the active parent card is highlighted.

### Fixed

- Let a parent card collapse while one of its children is the active thread. A collapsed list now keeps only the active child visible, the same way a collapsed shelf keeps its active thread, and the grandchild disclosure behaves the same way.

## [0.2.7] - 2026-09-06

### Added

- Showed how long a thread has been working next to its live status, such as "Working · 5m" or "Planning · 2h". The count starts when the sidebar first sees the thread busy, survives reloads, and resets after the thread stops or asks for input.
- Added a Project submenu to thread cards with project settings, rename, local path setup, and removal with typed confirmation.
- Added Copy thread link for project and personal threads.
- Added inline rename to child and grandchild thread menus.
- Added discovery of conventional root-level project icons.

### Fixed

- Avoided pull request lookups for pinned, running, pending, snoozed, and manually overridden threads during automatic cleanup.
- Added inline validation for automatic cleanup thresholds and snooze shortcuts, including a preview of the saved snooze menu.
- Fixed styling scope for project menus and dialogs, including padding, typography, and focus rings.

### Improved

- Updated the plugin description and source comments to reflect optional sort modes.
- Documented how closed and merged pull requests participate in automatic cleanup.

## [0.2.6] - 2026-09-05

### Fixed

- Bounded the browser cache to 500 lifecycle records and 100 expanded-thread IDs to prevent unbounded storage growth ([#1](https://github.com/yusuf8834/bb-sidebar/pull/1) by [@elianiva](https://github.com/elianiva)).
- Recovered from storage-quota errors by evicting sidebar caches one at a time, stopping as soon as the write succeeds to preserve remaining preferences ([#1](https://github.com/yusuf8834/bb-sidebar/pull/1) by [@elianiva](https://github.com/elianiva)).
- Preserved expansion recency across restarts so pruning removes the oldest entries.

### Contributors

- Thanks to [@elianiva](https://github.com/elianiva) for finding the unbounded browser storage growth and contributing the cache limits and quota-error recovery in [#1](https://github.com/yusuf8834/bb-sidebar/pull/1).

## [0.2.5] - 2026-09-05

### Added

- Added **Regenerate title** to thread context menus. Titles use only the last three accepted user-message texts, or fewer when available.
- Added a subtle spinner beside the title during generation, shared across cards, shelves, child rows, and search results, with reduced-motion support.

### Improved

- Used bb's configured inference model and fallback through a temporary hidden helper, with cleanup after generation and protection for manual title changes.
- Kept pending threads available instead of automatically settling them.
- Aligned the development CLI with Plugin SDK 0.4.47. Requires bb 0.42.0 or later and Plugin SDK 0.4.47 or later.

## [0.2.4] - 2026-08-30

### Added

- Added project removal to plugin settings with a compact two-step confirmation and server-side checks.
- Added archive actions to child and grandchild thread menus. Archived descendants no longer appear in badges, counts, or lists.
- Added CI checks for the SDK contract, tests, type checking, and production build.

### Improved

- Kept active child and grandchild threads visible when their surrounding shelves or lists are collapsed.
- Included matching child threads in search and made lifecycle, ordering, icon, and settings refreshes resilient to stale responses.
- Kept thread-card metadata in a stable reading order.

## [0.2.3] - 2026-08-26

### Added

- Added a collapsed grandchild level to the shared header and sidebar child-thread list, with per-child counts, disclosures, status styling, and thread navigation.

### Improved

- Kept parent badges scoped to direct children while exposing one nested level beneath each child.
- Matched child-title typography between the header menu and sidebar rows.

## [0.2.2] - 2026-08-26

### Added

- Added expandable child-thread badges to parent cards, including identity colors, direct-child counts, running and attention states, and persistent inline child lists.

### Improved

- Refreshed thread card styling and tightened child-row typography.
- Updated the README screenshots to show child threads in light and dark modes.

## [0.2.1] - 2026-08-25

### Fixed

- Prevented inactive, snoozed, and settled threads from briefly appearing under Active when returning from Settings or restarting bb.

## [0.2.0] - 2026-08-24

### Added

- Added a separate Pinned shelf above Active.
- Added an optional Inactive shelf for unpinned threads without recent activity, with a configurable hour threshold.
- Added automatic project icon detection and per-project image uploads.
- Added an empty state when no active threads remain.

### Improved

- Rebuilt the plugin settings page with related controls grouped into clear sections.
- Added a native file picker and current-icon preview to the project icon settings.
- Kept Pinned, Active, Inactive, Snoozed, and Settled expansion states across reloads.

### Fixed

- Kept the settings toggle thumb inside its track in both states.

## [0.1.3] - 2026-08-24

### Added

- Added an Active sort menu with Manual order, Recent activity, Date created, and Project options.
- Added project grouping with a faint outline around projects that contain multiple active threads.

### Improved

- Preserved saved manual order when viewing activity or creation-date sorts.
- Remembered the selected Active sort mode across reloads.
- Replaced the project-grouping icon with a simpler sort icon.

### Fixed

- Removed the focus outline that remained around the sort icon after choosing an option with the pointer.

## [0.1.2] - 2026-08-24

### Fixed

- Corrected the package and plugin identity to `bb-sidebar`, matching the repository and marketplace entry.
- Rebuilt frontend styles for the `bb-sidebar` scope so hover actions load correctly after installation.
- Removed the obsolete internal product name from source comments and release notes.

## [0.1.1] - 2026-08-24

### Added

- Added a collapsible Active section that remembers its state and keeps the open thread visible.
- Added project names to Snoozed rows, matching Settled rows.

### Improved

- Tightened spacing between the Snooze and Settle hover actions.
- Increased parked-row title contrast, muted project labels, and enlarged the separator dot.

### Fixed

- Hid the extra Snooze dropdown chevron without changing menu behavior.
- Fixed plugin stylesheet scoping after the BB Sidebar rename.

## [0.1.0] - 2026-08-23

- Initial public release.

[0.2.9]: https://github.com/yusuf8834/bb-sidebar/compare/v0.2.8...v0.2.9
[0.2.8]: https://github.com/yusuf8834/bb-sidebar/compare/v0.2.7...v0.2.8
[0.2.7]: https://github.com/yusuf8834/bb-sidebar/compare/v0.2.6...v0.2.7
[0.2.6]: https://github.com/yusuf8834/bb-sidebar/compare/v0.2.5...v0.2.6
[0.2.5]: https://github.com/yusuf8834/bb-sidebar/compare/v0.2.4...v0.2.5
[0.2.4]: https://github.com/yusuf8834/bb-sidebar/compare/v0.2.3...v0.2.4
[0.2.3]: https://github.com/yusuf8834/bb-sidebar/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/yusuf8834/bb-sidebar/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/yusuf8834/bb-sidebar/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/yusuf8834/bb-sidebar/compare/v0.1.3...v0.2.0
[0.1.3]: https://github.com/yusuf8834/bb-sidebar/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/yusuf8834/bb-sidebar/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/yusuf8834/bb-sidebar/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/yusuf8834/bb-sidebar/releases/tag/v0.1.0
[0.2.16]: https://github.com/yusuf8834/bb-sidebar/compare/v0.2.15...v0.2.16
[0.2.17]: https://github.com/yusuf8834/bb-sidebar/compare/v0.2.16...v0.2.17
