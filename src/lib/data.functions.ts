import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireMember } from "./auth.server";
import { COLORS } from "./constants";
import { newId, q } from "./db.server";
import { notify, notifyShoppingAdded } from "./push.server";
import {
  changeTaskDone,
  cleanupTaskGroup,
  linkTasks,
  moveTaskOrder,
  moveTaskToOrder,
  unlinkTask as unlinkTaskOrder,
} from "./task-order.server";
import type {
  Attachment,
  Point,
  Proposal,
  Room,
  ShoppingItem,
  Task,
  TopicComment,
  TopicDetail,
  TopicSummary,
} from "./types";

const id = z.string().min(1).max(64);
const optId = id.nullable();
const text = (max: number) => z.string().trim().max(max);
const price = z.number().min(0).max(100_000_000).nullable();

interface FileCols {
  file_id: string | null;
  file_name: string | null;
  file_mime: string | null;
}

function att(r: FileCols): Attachment | null {
  return r.file_id && r.file_name && r.file_mime
    ? { fileId: r.file_id, name: r.file_name, mime: r.file_mime }
    : null;
}

async function ownFile(homeId: string, fileId: string | null): Promise<string | null> {
  if (!fileId) return null;
  const rows = await q(`select 1 from files where id = $1 and home_id = $2`, [fileId, homeId]);
  return rows.length > 0 ? fileId : null;
}

async function ownRoom(homeId: string, roomId: string | null): Promise<string | null> {
  if (!roomId) return null;
  const rows = await q(`select 1 from rooms where id = $1 and home_id = $2`, [roomId, homeId]);
  return rows.length > 0 ? roomId : null;
}

function parsePolygon(raw: string | null): Point[] | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Point[];
  } catch {
    return null;
  }
}

/* ---------- Rooms ---------- */

export const getRooms = createServerFn({ method: "GET" }).handler(async (): Promise<Room[]> => {
  const me = await requireMember();
  const rows = await q<{ id: string; name: string; color: string; polygon: string | null }>(
    `select id, name, color, polygon from rooms where home_id = $1 order by created_at`,
    [me.homeId],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    color: r.color,
    polygon: parsePolygon(r.polygon),
  }));
});

export const saveRoom = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id: optId, name: text(60).min(1) }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    if (data.id) {
      await q(`update rooms set name = $1 where id = $2 and home_id = $3`, [
        data.name,
        data.id,
        me.homeId,
      ]);
      return { id: data.id };
    }
    const count = await q<{ n: number }>(
      `select count(*)::int as n from rooms where home_id = $1`,
      [me.homeId],
    );
    const color = COLORS[(count[0]?.n ?? 0) % COLORS.length] ?? COLORS[0];
    const roomId = newId();
    await q(`insert into rooms (id, home_id, name, color) values ($1, $2, $3, $4)`, [
      roomId,
      me.homeId,
      data.name,
      color,
    ]);
    return { id: roomId };
  });

export const deleteRoom = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    await q(`delete from rooms where id = $1 and home_id = $2`, [data.id, me.homeId]);
    return { ok: true };
  });

/* ---------- Tasks ---------- */

export const getTasks = createServerFn({ method: "GET" }).handler(async (): Promise<Task[]> => {
  const me = await requireMember();
  const rows = await q<
    FileCols & {
      id: string;
      title: string;
      room_id: string | null;
      done: boolean;
      created_by: string | null;
      created_at: string;
      group_id: string | null;
    }
  >(
    `select t.id, t.title, t.room_id, t.done, t.created_at, t.group_id, m.name as created_by,
            t.file_id, f.name as file_name, f.mime as file_mime
     from tasks t left join members m on m.id = t.created_by left join files f on f.id = t.file_id
     where t.home_id = $1 order by t.sort_order, t.created_at desc, t.id`,
    [me.homeId],
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    roomId: r.room_id,
    file: att(r),
    done: r.done,
    createdBy: r.created_by,
    createdAt: r.created_at,
    groupId: r.group_id,
  }));
});

export const addTask = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({ title: text(300).min(1), roomId: optId, fileId: optId, linkTo: id.optional() })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireMember();
    const taskId = newId();
    await q(
      `insert into tasks (id, home_id, title, room_id, file_id, created_by, sort_order)
       values ($1, $2, $3, $4, $5, $6, (select coalesce(min(sort_order), 1) - 1 from tasks where home_id = $2))`,
      [
        taskId,
        me.homeId,
        data.title,
        await ownRoom(me.homeId, data.roomId),
        await ownFile(me.homeId, data.fileId),
        me.id,
      ],
    );
    if (data.linkTo) await linkTasks(me.homeId, taskId, data.linkTo);
    notify(me, "task_new", {
      title: "Nytt gjøremål",
      body: `${me.name}: ${data.title}`,
      url: "/gjoremal",
    });
    return { id: taskId };
  });

export const updateTask = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({ id, title: text(300).min(1), roomId: optId, fileId: optId, linkTo: id.optional() })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireMember();
    await q(
      `update tasks set title = $1, room_id = $2, file_id = $3 where id = $4 and home_id = $5`,
      [
        data.title,
        await ownRoom(me.homeId, data.roomId),
        await ownFile(me.homeId, data.fileId),
        data.id,
        me.homeId,
      ],
    );
    if (data.linkTo) await linkTasks(me.homeId, data.id, data.linkTo);
    return { ok: true };
  });

export const moveTask = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id, direction: z.enum(["up", "down"]) }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    await moveTaskOrder(me.homeId, data.id, data.direction);
    return { ok: true };
  });

export const moveTaskTo = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ id, targetId: id, placement: z.enum(["before", "after"]) }).parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireMember();
    await moveTaskToOrder(me.homeId, data.id, data.targetId, data.placement);
    return { ok: true };
  });

export const unlinkTask = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    await unlinkTaskOrder(me.homeId, data.id);
    return { ok: true };
  });

export const setTaskDone = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id, done: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const task = await changeTaskDone(me.homeId, data.id, data.done);
    if (task && data.done) {
      notify(me, "task_done", {
        title: "Gjøremål fullført",
        body: `${me.name}: ${task.title}`,
        url: "/gjoremal",
      });
    }
    return { ok: true };
  });

export const deleteTask = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const rows = await q<{ group_id: string | null }>(
      `select group_id from tasks where id = $1 and home_id = $2`,
      [data.id, me.homeId],
    );
    await q(`delete from tasks where id = $1 and home_id = $2`, [data.id, me.homeId]);
    await cleanupTaskGroup(me.homeId, rows[0]?.group_id ?? null);
    return { ok: true };
  });

/* ---------- Shopping list ---------- */

const itemFields = {
  name: text(200).min(1),
  quantity: text(40),
  roomId: optId,
  store: text(80),
  price,
  url: text(1000),
  note: text(1000),
};

export const getShopping = createServerFn({ method: "GET" }).handler(
  async (): Promise<ShoppingItem[]> => {
    const me = await requireMember();
    const rows = await q<
      FileCols & {
        id: string;
        name: string;
        quantity: string;
        room_id: string | null;
        store: string;
        price: number | null;
        url: string;
        note: string;
        bought: boolean;
        created_by: string | null;
      }
    >(
      `select s.id, s.name, s.quantity, s.room_id, s.store, s.price, s.url, s.note, s.bought,
            m.name as created_by, s.file_id, f.name as file_name, f.mime as file_mime
     from shopping_items s left join members m on m.id = s.created_by left join files f on f.id = s.file_id
     where s.home_id = $1 order by s.bought, s.created_at desc`,
      [me.homeId],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      quantity: r.quantity,
      roomId: r.room_id,
      store: r.store,
      price: r.price,
      url: r.url,
      note: r.note,
      file: att(r),
      bought: r.bought,
      createdBy: r.created_by,
    }));
  },
);

export const addItem = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object(itemFields).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const itemId = newId();
    await q(
      `insert into shopping_items (id, home_id, name, quantity, room_id, store, price, url, note, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        itemId,
        me.homeId,
        data.name,
        data.quantity,
        await ownRoom(me.homeId, data.roomId),
        data.store,
        data.price,
        data.url,
        data.note,
        me.id,
      ],
    );
    notifyShoppingAdded(me, data.name);
    return { id: itemId };
  });

export const updateItem = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id, ...itemFields }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    await q(
      `update shopping_items set name = $1, quantity = $2, room_id = $3, store = $4, price = $5, url = $6, note = $7
       where id = $8 and home_id = $9`,
      [
        data.name,
        data.quantity,
        await ownRoom(me.homeId, data.roomId),
        data.store,
        data.price,
        data.url,
        data.note,
        data.id,
        me.homeId,
      ],
    );
    return { ok: true };
  });

export const setItemBought = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id, bought: z.boolean() }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    await q(
      `update shopping_items set bought = $1, bought_at = case when $1 then now() else null end
       where id = $2 and home_id = $3`,
      [data.bought, data.id, me.homeId],
    );
    return { ok: true };
  });

export const deleteItem = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    await q(`delete from shopping_items where id = $1 and home_id = $2`, [data.id, me.homeId]);
    return { ok: true };
  });

/* ---------- Discussions ---------- */

interface TopicRow {
  id: string;
  title: string;
  category: string;
  room_id: string | null;
  chosen_proposal_id: string | null;
  created_by: string | null;
  proposals: number;
  comments: number;
}

const TOPIC_SQL = `select t.id, t.title, t.category, t.room_id, t.chosen_proposal_id, m.name as created_by,
    (select count(*)::int from proposals p where p.topic_id = t.id) as proposals,
    (select count(*)::int from comments c where c.topic_id = t.id) as comments
  from topics t left join members m on m.id = t.created_by`;

function topicSummary(r: TopicRow): TopicSummary {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    roomId: r.room_id,
    decided: r.chosen_proposal_id !== null,
    proposals: r.proposals,
    comments: r.comments,
    createdBy: r.created_by,
  };
}

export const getTopics = createServerFn({ method: "GET" }).handler(
  async (): Promise<TopicSummary[]> => {
    const me = await requireMember();
    const rows = await q<TopicRow>(
      `${TOPIC_SQL} where t.home_id = $1 order by (t.chosen_proposal_id is not null), t.created_at desc`,
      [me.homeId],
    );
    return rows.map(topicSummary);
  },
);

export const getTopic = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string() }).parse(d))
  .handler(async ({ data }): Promise<TopicDetail | null> => {
    const me = await requireMember();
    const rows = await q<TopicRow>(`${TOPIC_SQL} where t.home_id = $1 and t.id = $2`, [
      me.homeId,
      data.id,
    ]);
    const topic = rows[0];
    if (!topic) return null;
    const proposals = await q<
      FileCols & {
        id: string;
        title: string;
        note: string;
        url: string;
        price: number | null;
        created_by: string | null;
        votes: number;
        voted: boolean;
      }
    >(
      `select p.id, p.title, p.note, p.url, p.price, m.name as created_by,
              p.file_id, f.name as file_name, f.mime as file_mime,
              (select count(*)::int from proposal_votes v where v.proposal_id = p.id) as votes,
              exists(select 1 from proposal_votes v where v.proposal_id = p.id and v.member_id = $2) as voted
       from proposals p left join members m on m.id = p.created_by left join files f on f.id = p.file_id
       where p.topic_id = $1 order by p.created_at`,
      [topic.id, me.id],
    );
    const comments = await q<
      FileCols & {
        id: string;
        body: string;
        created_by: string | null;
        color: string | null;
        created_at: string;
      }
    >(
      `select c.id, c.body, c.created_at, m.name as created_by, m.color,
              c.file_id, f.name as file_name, f.mime as file_mime
       from comments c left join members m on m.id = c.created_by left join files f on f.id = c.file_id
       where c.topic_id = $1 order by c.created_at`,
      [topic.id],
    );
    const proposalList: Proposal[] = proposals.map((p) => ({
      id: p.id,
      title: p.title,
      note: p.note,
      url: p.url,
      price: p.price,
      file: att(p),
      createdBy: p.created_by,
      votes: p.votes,
      votedByMe: p.voted,
      chosen: p.id === topic.chosen_proposal_id,
    }));
    const commentList: TopicComment[] = comments.map((c) => ({
      id: c.id,
      body: c.body,
      file: att(c),
      createdBy: c.created_by,
      createdByColor: c.color,
      createdAt: c.created_at,
    }));
    return { ...topicSummary(topic), proposalList, commentList };
  });

export const addTopic = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ title: text(200).min(1), category: text(20).min(1), roomId: optId }).parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireMember();
    const topicId = newId();
    await q(
      `insert into topics (id, home_id, title, category, room_id, created_by) values ($1, $2, $3, $4, $5, $6)`,
      [topicId, me.homeId, data.title, data.category, await ownRoom(me.homeId, data.roomId), me.id],
    );
    notify(me, "topic_new", {
      title: "Nytt drøftingstema",
      body: `${me.name}: ${data.title}`,
      url: `/drofting/${topicId}`,
    });
    return { id: topicId };
  });

export const updateTopic = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id, title: text(200).min(1), category: text(20).min(1), roomId: optId }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    await ownTopic(me.homeId, data.id);
    await q(`update topics set title = $1, category = $2, room_id = $3 where id = $4 and home_id = $5`,
      [data.title, data.category, await ownRoom(me.homeId, data.roomId), data.id, me.homeId]);
    return { ok: true };
  });

export const deleteTopic = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    await q(`delete from topics where id = $1 and home_id = $2`, [data.id, me.homeId]);
    return { ok: true };
  });

async function ownTopic(homeId: string, topicId: string) {
  const rows = await q<{ id: string; title: string }>(
    `select id, title from topics where id = $1 and home_id = $2`,
    [topicId, homeId],
  );
  const topic = rows[0];
  if (!topic) throw new Error("Temaet finnes ikke");
  return topic;
}

async function ownProposal(homeId: string, proposalId: string) {
  const rows = await q<{
    id: string;
    topic_id: string;
    title: string;
    note: string;
    url: string;
    price: number | null;
    file_id: string | null;
    room_id: string | null;
    topic_title: string;
  }>(
    `select p.id, p.topic_id, p.title, p.note, p.url, p.price, p.file_id, t.room_id, t.title as topic_title
     from proposals p join topics t on t.id = p.topic_id where p.id = $1 and t.home_id = $2`,
    [proposalId, homeId],
  );
  const proposal = rows[0];
  if (!proposal) throw new Error("Forslaget finnes ikke");
  return proposal;
}

export const addProposal = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        topicId: id,
        title: text(200).min(1),
        note: text(2000),
        url: text(1000),
        price,
        fileId: optId,
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const me = await requireMember();
    const topic = await ownTopic(me.homeId, data.topicId);
    const proposalId = newId();
    await q(
      `insert into proposals (id, topic_id, title, note, url, price, file_id, created_by) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        proposalId,
        topic.id,
        data.title,
        data.note,
        data.url,
        data.price,
        await ownFile(me.homeId, data.fileId),
        me.id,
      ],
    );
    notify(me, "proposal_new", {
      title: `Nytt forslag: ${topic.title}`,
      body: `${me.name} foreslår ${data.title}`,
      url: `/drofting/${topic.id}`,
    });
    return { id: proposalId };
  });

export const updateProposal = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id, title: text(200).min(1), note: text(2000), url: text(1000), price, fileId: optId }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const proposal = await ownProposal(me.homeId, data.id);
    await q(`update proposals set title = $1, note = $2, url = $3, price = $4, file_id = $5 where id = $6`,
      [data.title, data.note, data.url, data.price, await ownFile(me.homeId, data.fileId), proposal.id]);
    return { ok: true };
  });

export const deleteProposal = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const proposal = await ownProposal(me.homeId, data.id);
    await q(
      `update topics set chosen_proposal_id = null where id = $1 and chosen_proposal_id = $2`,
      [proposal.topic_id, proposal.id],
    );
    await q(`delete from proposals where id = $1`, [proposal.id]);
    return { ok: true };
  });

export const toggleVote = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ proposalId: id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const proposal = await ownProposal(me.homeId, data.proposalId);
    const removed = await q(
      `delete from proposal_votes where proposal_id = $1 and member_id = $2 returning 1 as x`,
      [proposal.id, me.id],
    );
    if (removed.length === 0) {
      await q(
        `insert into proposal_votes (proposal_id, member_id) values ($1, $2) on conflict do nothing`,
        [proposal.id, me.id],
      );
    }
    return { ok: true };
  });

export const addComment = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ topicId: id, body: text(4000), fileId: optId }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const topic = await ownTopic(me.homeId, data.topicId);
    const fileId = await ownFile(me.homeId, data.fileId);
    if (!data.body && !fileId) throw new Error("Tom kommentar");
    await q(
      `insert into comments (id, topic_id, body, file_id, created_by) values ($1, $2, $3, $4, $5)`,
      [newId(), topic.id, data.body, fileId, me.id],
    );
    notify(me, "comment_new", {
      title: topic.title,
      body: `${me.name}: ${data.body || "la ved en fil"}`.slice(0, 160),
      url: `/drofting/${topic.id}`,
    });
    return { ok: true };
  });

export const updateComment = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ id, body: text(4000), fileId: optId }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const rows = await q<{ id: string }>(
      `select c.id from comments c join topics t on t.id = c.topic_id where c.id = $1 and t.home_id = $2`,
      [data.id, me.homeId]);
    if (!rows[0]) throw new Error("Kommentaren finnes ikke");
    const fileId = await ownFile(me.homeId, data.fileId);
    if (!data.body && !fileId) throw new Error("Tom kommentar");
    await q(`update comments set body = $1, file_id = $2 where id = $3`, [data.body, fileId, data.id]);
    return { ok: true };
  });

export const chooseProposal = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ topicId: id, proposalId: optId }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const topic = await ownTopic(me.homeId, data.topicId);
    if (!data.proposalId) {
      await q(`update topics set chosen_proposal_id = null where id = $1`, [topic.id]);
      return { ok: true };
    }
    const proposal = await ownProposal(me.homeId, data.proposalId);
    if (proposal.topic_id !== topic.id) throw new Error("Forslaget hører ikke til temaet");
    await q(`update topics set chosen_proposal_id = $1 where id = $2`, [proposal.id, topic.id]);
    notify(me, "topic_decided", {
      title: `Avgjort: ${topic.title}`,
      body: `${me.name} valgte ${proposal.title}`,
      url: `/drofting/${topic.id}`,
    });
    return { ok: true };
  });

export const proposalToShopping = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ proposalId: id }).parse(d))
  .handler(async ({ data }) => {
    const me = await requireMember();
    const p = await ownProposal(me.homeId, data.proposalId);
    await q(
      `insert into shopping_items (id, home_id, name, room_id, price, url, note, file_id, created_by)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        newId(),
        me.homeId,
        p.title,
        p.room_id,
        p.price,
        p.url,
        `Fra drøfting: ${p.topic_title}`,
        p.file_id,
        me.id,
      ],
    );
    notifyShoppingAdded(me, p.title);
    return { ok: true };
  });
