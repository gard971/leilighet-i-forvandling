// @vitest-environment node
import { beforeAll, beforeEach, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    inputValidator: (parse: (data: unknown) => unknown) => ({
      handler: (run: (args: { data: unknown }) => unknown) => (args: { data: unknown }) => run({ data: parse(args.data) }),
    }),
    handler: (run: unknown) => run,
  }),
}));
vi.mock("@/lib/auth.server", () => ({ requireMember: async () => ({ id: "member", homeId: "home", name: "Test" }) }));
vi.mock("@/lib/push.server", () => ({ notify: vi.fn(), notifyShoppingAdded: vi.fn() }));
import { q } from "@/lib/db.server";
import { updateTopic, updateProposal, updateComment } from "@/lib/data.functions";

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("DATA_DIR", "memory://");
  await q(`insert into homes (id, name, code_hash) values ('home', 'Test', ''), ('other', 'Other', '')`);
  await q(`insert into members (id, home_id, name, color) values ('member', 'home', 'Test', '#ffffff')`);
}, 60_000);
beforeEach(async () => {
  await q(`delete from topics`);
  await q(`insert into topics (id, home_id, title, category, chosen_proposal_id) values ('topic', 'home', 'Sofa', 'mobler', 'proposal'), ('foreign', 'other', 'Privat', 'mobler', null)`);
  await q(`insert into proposals (id, topic_id, title) values ('proposal', 'topic', 'Gammel'), ('foreign-proposal', 'foreign', 'Privat')`);
  await q(`insert into comments (id, topic_id, body) values ('comment', 'topic', 'Gammel'), ('foreign-comment', 'foreign', 'Privat')`);
  await q(`insert into proposal_votes (proposal_id, member_id) values ('proposal', 'member')`);
});
it("edits the topic without losing its chosen proposal", async () => {
  await updateTopic({ data: { id: "topic", title: " Ny sofa ", category: "farger", roomId: null } });
  expect((await q(`select title, category, chosen_proposal_id from topics where id = 'topic'`))[0]).toEqual({ title: "Ny sofa", category: "farger", chosen_proposal_id: "proposal" });
});
it("edits proposal details without losing votes", async () => {
  await updateProposal({ data: { id: "proposal", title: "Ny", note: "Notat", url: "https://example.com", price: 1200, fileId: null } });
  expect((await q(`select title, note, url, price from proposals where id = 'proposal'`))[0]).toEqual({ title: "Ny", note: "Notat", url: "https://example.com", price: 1200 });
  expect(await q(`select count(*)::int as n from proposal_votes where proposal_id = 'proposal'`)).toEqual([{ n: 1 }]);
});
it("edits comments and refuses an empty comment", async () => {
  await updateComment({ data: { id: "comment", body: "Ny kommentar", fileId: null } });
  expect(await q(`select body from comments where id = 'comment'`)).toEqual([{ body: "Ny kommentar" }]);
  await expect(updateComment({ data: { id: "comment", body: " ", fileId: null } })).rejects.toThrow("Tom kommentar");
});
it("cannot edit content in another home", async () => {
  await expect(updateTopic({ data: { id: "foreign", title: "Ny", category: "mobler", roomId: null } })).rejects.toThrow();
  await expect(updateProposal({ data: { id: "foreign-proposal", title: "Ny", note: "", url: "", price: null, fileId: null } })).rejects.toThrow();
  await expect(updateComment({ data: { id: "foreign-comment", body: "Ny", fileId: null } })).rejects.toThrow();
});
