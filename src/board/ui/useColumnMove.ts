import { useState, type DragEvent } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { errorDetail, toast } from "../../lib/toast";
import type { boardRpcContract, BoardSnapshot } from "../contract";
import { moveKey, type ColumnDrop } from "../column-order";

/**
 * Dragging a column by its header to another place on the board. One
 * project's order is stored for everyone (a Linear-linked project keeps it
 * across syncs, like the order set in Settings); the merged view's order is
 * saved on this device, since each project orders its own columns.
 */
export function useColumnMove({
  projectId,
  snapshot,
  keys,
  savedOrder,
  saveOrder,
  patch,
  refresh,
}: {
  projectId: string | null;
  snapshot: BoardSnapshot | null;
  /** Every column key in view, hidden columns included, in board order. */
  keys: readonly string[];
  /** The merged view's saved order (lowercase column names). */
  savedOrder: readonly string[];
  saveOrder(next: readonly string[]): void;
  patch(update: (current: BoardSnapshot) => BoardSnapshot): void;
  refresh(): Promise<void>;
}) {
  const rpc = useRpc<typeof boardRpcContract>();
  const [moving, setMoving] = useState<string | null>(null);
  const [target, setTarget] = useState<ColumnDrop | null>(null);
  const end = () => {
    setMoving(null);
    setTarget(null);
  };

  const move = (moved: string, to: ColumnDrop) => {
    const next = moveKey(keys, moved, to);
    if (next.every((key, index) => key === keys[index])) return;
    if (projectId === null) {
      // Columns of projects out of view keep their saved places, after the ones in view.
      saveOrder([...next, ...savedOrder.filter((key) => !next.includes(key))]);
      return;
    }
    if (!snapshot) return;
    const columnsById = new Map(snapshot.columns.map((column) => [column.id, column]));
    patch((current) => ({
      ...current,
      columns: current.columns.map((column) =>
        next.includes(column.id) ? { ...column, position: next.indexOf(column.id) } : column,
      ),
    }));
    const linked = snapshot.projects.some((project) => project.projectId === projectId && project.linear);
    const request = linked
      ? rpc.call("setColumnOrder", { projectId, columnIds: next })
      : rpc.call("setLocalColumns", {
          projectId,
          columns: next.map((id) => {
            const column = columnsById.get(id)!;
            return { id, name: column.name, category: column.category };
          }),
        });
    request.catch((caught: unknown) => {
      toast.error("Could not move the column", { description: errorDetail(caught) });
      void refresh();
    });
  };

  return {
    /** Key of the column being dragged. */
    moving,
    /** The side of this column the dragged one would land on, if it is the drop target. */
    dropSide: (key: string) => (target?.key === key ? target.side : null),
    headerProps: (key: string) => ({
      draggable: true,
      title: "Drag to move the column",
      onDragStart: (event: DragEvent) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", key);
        setMoving(key);
      },
      onDragEnd: end,
    }),
    /** Handles a dragover on this column; false when no column is being dragged. */
    dragOver(key: string, event: DragEvent<HTMLElement>): boolean {
      if (!moving) return false;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const box = event.currentTarget.getBoundingClientRect();
      const side = event.clientX > box.left + box.width / 2 ? "after" : "before";
      if (target?.key !== key || target.side !== side) setTarget({ key, side });
      return true;
    },
    /** Handles a drop on this column; false when no column is being dragged. */
    drop(key: string, event: DragEvent<HTMLElement>): boolean {
      if (!moving) return false;
      event.preventDefault();
      move(moving, target ?? { key, side: "before" });
      end();
      return true;
    },
  };
}
