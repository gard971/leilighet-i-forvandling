import { newId, q } from "./db.server";
import {
  completionBlocker,
  moveTaskItems,
  moveTaskTo as moveTaskToItems,
  reopenBlocker,
  type TaskMoveDirection,
  type TaskPlacement,
  type TaskOrderItem,
} from "./task-order";

interface TaskRow {
  id: string;
  title: string;
  done: boolean;
  group_id: string | null;
}

function orderItem(row: TaskRow): TaskOrderItem {
  return { id: row.id, title: row.title, done: row.done, groupId: row.group_id };
}

async function orderedTasks(homeId: string): Promise<TaskOrderItem[]> {
  const rows = await q<TaskRow>(
    `select id, title, done, group_id from tasks where home_id = $1 order by sort_order, created_at desc, id`,
    [homeId],
  );
  return rows.map(orderItem);
}

async function saveOrder(homeId: string, items: TaskOrderItem[]): Promise<void> {
  for (const [index, item] of items.entries()) {
    await q(`update tasks set sort_order = $1, group_id = $2 where id = $3 and home_id = $4`, [
      index + 1,
      item.groupId,
      item.id,
      homeId,
    ]);
  }
}

export async function moveTaskOrder(
  homeId: string,
  id: string,
  direction: TaskMoveDirection,
): Promise<void> {
  const items = await orderedTasks(homeId);
  const next = moveTaskItems(items, id, direction);
  if (next !== items) await saveOrder(homeId, next);
}

export async function moveTaskToOrder(
  homeId: string,
  id: string,
  targetId: string,
  placement: TaskPlacement,
): Promise<void> {
  const items = await orderedTasks(homeId);
  const next = moveTaskToItems(items, id, targetId, placement);
  if (next !== items) await saveOrder(homeId, next);
}

/** Link a task immediately after another. A grouped task can accept an ungrouped task after itself. */
export async function linkTasks(homeId: string, taskId: string, targetId: string): Promise<void> {
  if (taskId === targetId) throw new Error("Velg et annet gjøremål");
  const items = await orderedTasks(homeId);
  const task = items.find((item) => item.id === taskId);
  const target = items.find((item) => item.id === targetId);
  if (!task || !target) throw new Error("Gjøremålet finnes ikke");
  if (task.groupId && task.groupId === target.groupId) return;
  if (task.groupId && target.groupId)
    throw new Error("Gjøremålene tilhører allerede hver sin kobling");

  const groupId = task.groupId ?? target.groupId ?? newId();
  const moving = task.groupId ? target : task;
  const anchor = task.groupId ? task : target;
  const next = items.filter((item) => item.id !== moving.id);
  const anchorIndex = next.findIndex((item) => item.id === anchor.id);
  if (anchorIndex < 0) throw new Error("Gjøremålet finnes ikke");
  next.splice(anchorIndex + 1, 0, { ...moving, groupId });
  await saveOrder(
    homeId,
    next.map((item) =>
      item.id === task.id || item.id === target.id ? { ...item, groupId } : item,
    ),
  );
}

export async function unlinkTask(homeId: string, taskId: string): Promise<void> {
  const rows = await q<{ group_id: string | null }>(
    `select group_id from tasks where id = $1 and home_id = $2`,
    [taskId, homeId],
  );
  const groupId = rows[0]?.group_id;
  if (!groupId) return;
  await q(`update tasks set group_id = null where id = $1 and home_id = $2`, [taskId, homeId]);
  const remaining = await q<{ id: string }>(
    `select id from tasks where home_id = $1 and group_id = $2`,
    [homeId, groupId],
  );
  if (remaining.length === 1) {
    await q(`update tasks set group_id = null where id = $1 and home_id = $2`, [
      remaining[0]?.id ?? "",
      homeId,
    ]);
  }
}

export async function cleanupTaskGroup(homeId: string, groupId: string | null): Promise<void> {
  if (!groupId) return;
  const remaining = await q<{ id: string }>(
    `select id from tasks where home_id = $1 and group_id = $2`,
    [homeId, groupId],
  );
  if (remaining.length === 1) {
    await q(`update tasks set group_id = null where id = $1 and home_id = $2`, [
      remaining[0]?.id ?? "",
      homeId,
    ]);
  }
}

export async function changeTaskDone(
  homeId: string,
  id: string,
  done: boolean,
): Promise<{ title: string } | null> {
  const items = await orderedTasks(homeId);
  const blocker = done ? completionBlocker(items, id) : reopenBlocker(items, id);
  if (blocker) {
    throw new Error(
      done
        ? `Fullfør «${blocker}» først`
        : `«${blocker}» er fullført senere i koblingen. Gjør det om til å gjøre først.`,
    );
  }
  const rows = await q<{ title: string }>(
    `update tasks set done = $1, done_at = case when $1 then now() else null end
     where id = $2 and home_id = $3 and done <> $1 returning title`,
    [done, id, homeId],
  );
  return rows[0] ?? null;
}
