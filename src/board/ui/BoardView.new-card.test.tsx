// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BoardCard, BoardSnapshot } from "../contract";
import { BoardView } from "./BoardView";

const card = (id: string, projectId: string, columnId: string): BoardCard => ({
  id,
  projectId,
  columnId,
  title: id,
  description: "",
  position: 0,
  threadId: null,
  parentCardId: null,
  priority: 0,
  linear: null,
  linearProject: null,
  assignee: null,
  createdAt: 0,
  updatedAt: 0,
});

// Two projects share the column, so the form also shows its project picker.
const snapshot: BoardSnapshot = {
  projects: [],
  columns: [
    { id: "c1", projectId: "p1", name: "Todo", category: "unstarted", position: 0, linearStateId: null, color: null },
    { id: "c2", projectId: "p2", name: "Todo", category: "unstarted", position: 0, linearStateId: null, color: null },
  ],
  cards: [card("k1", "p1", "c1"), card("k2", "p2", "c2")],
  relations: [],
  duplicates: [],
  waits: [],
  externalAgents: [],
  linearConfigured: false,
  linearViewerId: null,
};

vi.mock("@get-bb/plugin-sdk/app", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useRpc: () => ({ call: vi.fn(async () => ({})) }),
  useBbNavigate: () => vi.fn(),
  useSdk: () => ({}),
  useSidebarThreadRowStatuses: () => new Map(),
}));
vi.mock("./useBoard", () => ({
  useBoard: () => ({ snapshot, error: null, refresh: vi.fn(), patch: vi.fn() }),
}));

describe("BoardView new card form", () => {
  it("stays open for presses inside it and closes on a press outside", () => {
    render(
      <BoardView
        projectId={null}
        threads={[]}
        threadProjectIds={[]}
        pinnedProjectIds={[]}
        projects={[
          { id: "p1", name: "One", isPersonal: false },
          { id: "p2", name: "Two", isPersonal: false },
        ]}
        isSettled={() => false}
        activeThreadId={null}
        providerById={new Map()}
        projectIconRevision={0}
        onNavigate={() => {}}
        childrenByParent={new Map()}
        expandedChildParentIds={new Set()}
        showRunningChildrenWhenCollapsed={false}
        onToggleChildren={() => {}}
        now={0}
        onSettleThread={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "New card in Todo" }));
    fireEvent.pointerDown(screen.getByLabelText("New card title"));
    fireEvent.pointerDown(screen.getByLabelText("Project for the new card"));
    expect(screen.getByLabelText("New card title")).toBeTruthy();

    fireEvent.pointerDown(document.body);
    expect(screen.queryByLabelText("New card title")).toBeNull();
  });
});
