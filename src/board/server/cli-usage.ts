// `bb sidebar board --help`: every board subcommand runCli in index.ts accepts.
export const BOARD_CLI_USAGE = `  board list [--all] [--column <name>]   Cards in this project (or every project).
  board show [cardRef]                   One card; cardRef defaults to this thread's card.
  board waits [--all]                    What each idle in-flight card thread waits on: you, a scheduled
                                         wake, an outside event, or nothing (stalled).
  board watches <source> <json>          For an outside service that wakes threads (e.g. a PR watcher):
                                         replace all its watches, [{"threadId","reason"}]; [] clears them.
  board project <cardRef> <linear project name|->  Assign, change, or clear a card's Linear project.
  board create <title...> [--project <projectId>] [--column <name>] [--parent <cardRef>] [--blocked-by <cardRef>]
  board move <cardRef> <column...>       Move a card to a column (name, case-insensitive). A Done
                                         column is refused while a child card is not Done/Canceled.
  board block <cardRef> <blockerRef>     Mark <cardRef> blocked by <blockerRef>.
  board unblock <cardRef> <blockerRef>   Remove that blocking relation.
  board parent <cardRef> <parentRef|->   Make a card a sub-item of another, or clear it.
  board duplicate <cardRef> <mainRef|->  Mark a card a duplicate of the main card, or clear it.
  board link <cardRef> <threadId|->      Link a card to a thread, or unlink it.
  board shipped <projectId> <columns|default>   Set shipped Linear columns (comma-separated names).
  board card-threads <projectId> <threadProjectId|default> [environmentProviderId|default]
                                         Where the card page starts this project's card threads.
  board instructions <projectId> [on|off|default] [--text <workflow>|-]
                                         What threads working this board's cards are told (default: on
                                         when linked to Linear), plus its workflow text; prints the result.
  board move-link <fromProjectId> <toProjectId>  Move a Linear link, its cards and their threads, to an unlinked project.
  board sync                             Pull every linked project from Linear now.

cardRef: a card id, a Linear identifier such as TRA-123, or "this" (the
thread running the command). "this" creates the thread's card when missing.`;
