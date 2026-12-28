import { describe, expect, it } from "vitest";
import { pickRecipients } from "@/lib/notify-rules";
import { shoppingTotals } from "@/lib/shopping-totals";

describe("notification recipients", () => {
  it("never notifies the person who did the action", () => {
    expect(pickRecipients(["kari", "ola", "nora"], [], "kari", "task_new")).toEqual(["ola", "nora"]);
  });

  it("skips people who switched that notification type off", () => {
    const prefs = [{ memberId: "ola", type: "task_new", enabled: false }];
    expect(pickRecipients(["kari", "ola", "nora"], prefs, "kari", "task_new")).toEqual(["nora"]);
  });

  it("still sends other types to someone who switched one type off", () => {
    const prefs = [{ memberId: "ola", type: "task_new", enabled: false }];
    expect(pickRecipients(["kari", "ola"], prefs, "kari", "comment_new")).toEqual(["ola"]);
  });
});

describe("shopping list totals", () => {
  it("sums remaining and bought separately, counting missing prices as 0", () => {
    const totals = shoppingTotals([
      { price: 4990, bought: false },
      { price: 250, bought: false },
      { price: null, bought: false },
      { price: 1200, bought: true },
    ]);
    expect(totals).toEqual({ remaining: 5240, bought: 1200 });
  });
});
