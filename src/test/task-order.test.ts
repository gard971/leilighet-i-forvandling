import { describe, expect, it } from "vitest";
import {
  completionBlocker,
  moveTaskItems,
  moveTaskTo,
  reopenBlocker,
  taskBlocks,
  type TaskOrderItem,
} from "@/lib/task-order";

function task(id: string, groupId: string | null = null, done = false): TaskOrderItem {
  return { id, title: id, done, groupId };
}

describe("task priority and linked sequences", () => {
  it("moves one task past its neighbour", () => {
    const items = [task("a"), task("b"), task("c")];
    expect(moveTaskItems(items, "b", "up").map((t) => t.id)).toEqual(["b", "a", "c"]);
    expect(moveTaskItems(items, "b", "down").map((t) => t.id)).toEqual(["a", "c", "b"]);
  });

  it("moves every linked task as one block", () => {
    const items = [task("a"), task("b", "group"), task("c", "group"), task("d")];
    expect(taskBlocks(items).map((block) => block.map((t) => t.id))).toEqual([
      ["a"],
      ["b", "c"],
      ["d"],
    ]);
    expect(moveTaskItems(items, "b", "down").map((t) => t.id)).toEqual(["a", "d", "b", "c"]);
    expect(moveTaskItems(items, "c", "up").map((t) => t.id)).toEqual(["b", "c", "a", "d"]);
  });

  it("drops a linked block before or after another block", () => {
    const items = [task("a"), task("b", "group"), task("c", "group"), task("d")];
    expect(moveTaskTo(items, "b", "d", "after").map((t) => t.id)).toEqual(["a", "d", "b", "c"]);
    expect(moveTaskTo(items, "c", "a", "before").map((t) => t.id)).toEqual(["b", "c", "a", "d"]);
    expect(moveTaskTo(items, "b", "c", "after")).toBe(items);
  });

  it("does not move past the ends of the list", () => {
    const items = [task("a"), task("b")];
    expect(moveTaskItems(items, "a", "up")).toBe(items);
    expect(moveTaskItems(items, "b", "down")).toBe(items);
  });

  it("requires earlier linked tasks before completing a later one", () => {
    const items = [task("a", "group"), task("b", "group"), task("c", "group")];
    expect(completionBlocker(items, "c")).toBe("a");
    expect(
      completionBlocker([task("a", "group", true), task("b", "group"), task("c", "group")], "c"),
    ).toBe("b");
    expect(
      completionBlocker(
        [task("a", "group", true), task("b", "group", true), task("c", "group")],
        "c",
      ),
    ).toBeNull();
    expect(completionBlocker([task("a"), task("b")], "b")).toBeNull();
  });

  it("does not reopen an earlier task while a later linked task is done", () => {
    const items = [task("a", "group", true), task("b", "group", true), task("c", "group")];
    expect(reopenBlocker(items, "a")).toBe("b");
    expect(reopenBlocker(items, "b")).toBeNull();
    expect(reopenBlocker([task("a", "group"), task("b", "group")], "a")).toBeNull();
  });
});
