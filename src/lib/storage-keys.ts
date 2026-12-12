// Lower priorities are evicted first. Existing keys and versions are durable.
export const STORAGE_KEYS = {
  // Runtime start stamps for duration labels.
  workingSince: { key: "bb-sidebar:working-since:v1", evictionPriority: 10 },
  // Last RPC inbox order.
  inboxOrder: { key: "bb-sidebar:inbox-order-cache:v1", evictionPriority: 20 },
  // Last RPC lifecycle rows.
  lifecycle: { key: "bb-sidebar:lifecycle-cache:v1", evictionPriority: 30 },
  // Expanded child parent IDs.
  childExpansion: { key: "bb-sidebar:child-expansion:v1", evictionPriority: 40 },
  // Collapsed project IDs.
  projectCollapse: { key: "bb-sidebar:project-collapse:v1", evictionPriority: 50 },
  // Selected projects in this window's session storage; empty means all.
  projectScope: { key: "bb-sidebar:project-scope:v1", evictionPriority: 85 },
  // Project shortcuts saved on this device, in pin order.
  pinnedProjects: { key: "bb-sidebar:pinned-projects:v1", evictionPriority: 90 },
  // Project slots in the Active shelf's project view, on this device.
  projectOrder: { key: "bb-sidebar:project-order:v1", evictionPriority: 88 },
  environmentCollapse: { key: "bb-sidebar:environment-collapse:v1", evictionPriority: 55 },
  environmentGrouping: { key: "bb-sidebar:environment-grouping:v1", evictionPriority: 71 },
  // Whether a project with one Active thread still gets a header.
  singleThreadProjectGrouping: { key: "bb-sidebar:single-thread-project-grouping:v1", evictionPriority: 72 },
  // Shelf disclosure booleans.
  shelfExpansion: { key: "bb-sidebar:shelf-expansion:v1", evictionPriority: 60 },
  // Active shelf sort mode.
  activeSort: { key: "bb-sidebar:active-sort:v1", evictionPriority: 70 },
  // Last RPC sidebar settings.
  settings: { key: "bb-sidebar:settings-cache:v1", evictionPriority: 80 },
  // Read-only legacy project grouping migration.
  activeGrouping: { key: "bb-sidebar:active-grouping:v1", evictionPriority: 65 },
  // Machine selected for port links on this device.
  portLinkHost: { key: "bb-sidebar:port-link-host:v1", evictionPriority: 75 },
  // Sidebar width, and the list and board widths to return to (board mode).
  sidebarWidth: { key: "bb-sidebar:width:v2", evictionPriority: 87 },
  // Board filters on this device.
  boardAssignee: { key: "bb-sidebar:board-assignee:v1", evictionPriority: 86 },
  boardLinearProject: { key: "bb-sidebar:board-linear-project:v1", evictionPriority: 86.1 },
  boardHiddenColumns: { key: "bb-sidebar:board-hidden-columns:v1", evictionPriority: 86.2 },
  boardSort: { key: "bb-sidebar:board-sort:v1", evictionPriority: 86.3 },
  boardPinnedCards: { key: "bb-sidebar:board-pinned-cards:v1", evictionPriority: 86.4 },
  boardColumnOrder: { key: "bb-sidebar:board-column-order:v1", evictionPriority: 86.5 },
} as const;

/** bb's composer draft for a "New subthread" under this parent; bb stores it, not this plugin. */
export function subthreadDraftKey(parentThreadId: string): string {
  return `bb-sidebar:subthread:${parentThreadId}`;
}

export const PLUGIN_STORAGE_KEYS = Object.values(STORAGE_KEYS)
  .sort((a, b) => a.evictionPriority - b.evictionPriority)
  .map(({ key }) => key);
