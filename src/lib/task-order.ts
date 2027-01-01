export type TaskMoveDirection = "up" | "down";

export interface TaskOrderItem {
  id: string;
  title: string;
  done: boolean;
  groupId: string | null;
}

/** Contiguous tasks with the same group id form one movable block. */
export function taskBlocks<T extends TaskOrderItem>(items: T[]): T[][] {
  const blocks: T[][] = [];
  for (const item of items) {
    const previous = blocks[blocks.length - 1];
    if (item.groupId && previous?.[0]?.groupId === item.groupId) previous.push(item);
    else blocks.push([item]);
  }
  return blocks;
}

export function moveTaskItems<T extends TaskOrderItem>(
  items: T[],
  id: string,
  direction: TaskMoveDirection,
): T[] {
  const blocks = taskBlocks(items);
  const index = blocks.findIndex((block) => block.some((item) => item.id === id));
  const other = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || other < 0 || other >= blocks.length) return items;
  const next = [...blocks];
  const current = next[index];
  const target = next[other];
  if (!current || !target) return items;
  next[index] = target;
  next[other] = current;
  return next.flat();
}

/** The first earlier, unfinished task in a linked sequence. */
export function completionBlocker(items: TaskOrderItem[], id: string): string | null {
  const task = items.find((item) => item.id === id);
  if (!task?.groupId) return null;
  const group = items.filter((item) => item.groupId === task.groupId);
  const index = group.findIndex((item) => item.id === id);
  for (const earlier of group.slice(0, index)) {
    if (!earlier.done) return earlier.title;
  }
  return null;
}

/** A later completed task prevents reopening an earlier linked task. */
export function reopenBlocker(items: TaskOrderItem[], id: string): string | null {
  const task = items.find((item) => item.id === id);
  if (!task?.groupId) return null;
  const group = items.filter((item) => item.groupId === task.groupId);
  const index = group.findIndex((item) => item.id === id);
  for (const later of group.slice(index + 1)) {
    if (later.done) return later.title;
  }
  return null;
}
