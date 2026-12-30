import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db.server", () => ({ q: vi.fn() }));

import { q } from "@/lib/db.server";
import { scanFloorplan } from "@/lib/floorplan.server";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.mocked(q).mockReset();
});

function mockScan(polygon: number[][]) {
  vi.stubEnv("AI_API_KEY", "test-key");
  vi.stubEnv("AI_MODEL", undefined);
  vi.stubEnv("AI_SCAN_DEBUG", undefined);
  vi.mocked(q).mockResolvedValue([{ mime: "image/png", data: new Uint8Array([1]) }]);
  const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify({ rooms: [{ name: "Balkong", polygon }] }) } }],
  })));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("floor plan scan coordinates", () => {
  it("converts a non-rectangular balcony from 0–1000 to percentages without swapping axes", async () => {
    const fetchMock = mockScan([[250, 480], [720, 480], [720, 650], [580, 650], [580, 800], [250, 800]]);
    expect(await scanFloorplan("home", "file")).toEqual({ ok: true, doors: [], rooms: [{
      name: "Balkong", polygon: [[25, 48], [72, 48], [72, 65], [58, 65], [58, 80], [25, 80]],
    }] });
    const request = JSON.parse(fetchMock.mock.calls[0]?.[1].body ?? "{}");
    expect(request.model).toBe("gemini-3.5-flash-lite");
    expect(request.messages[0].content[0].text).toContain("Hvert punkt er [x,y], ALDRI [y,x]");
  });

  it("uses the explicit scale even for a room located entirely near the upper-left corner", async () => {
    mockScan([[20, 10], [90, 10], [90, 80], [20, 80]]);
    expect(await scanFloorplan("home", "file")).toEqual({ ok: true, doors: [], rooms: [{
      name: "Balkong", polygon: [[2, 1], [9, 1], [9, 8], [2, 8]],
    }] });
  });

  it("rejects invalid coordinates instead of collapsing them onto the image edge", async () => {
    mockScan([[250, 480], [1200, 480], [720, 800]]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await scanFloorplan("home", "file")).toEqual({ ok: false, reason: "failed" });
  });

  it("does not log the raw response unless debugging is explicitly enabled", async () => {
    mockScan([[0, 0], [1000, 0], [1000, 1000]]);
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    await scanFloorplan("home", "file");
    expect(log).not.toHaveBeenCalled();
    vi.stubEnv("AI_SCAN_DEBUG", "1");
    await scanFloorplan("home", "file");
    expect(log).toHaveBeenCalledWith("Floor plan scan raw response:", expect.any(String));
  });
});
 describe("door scan", () => {
  it("converts door endpoints on the same scale as room polygons", async () => {
    const fetchMock = mockScan([[0, 0], [1000, 0], [1000, 1000]]);
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ rooms: [], doors: [{ start: [250, 480], end: [350, 480] }] }) } }] })));
    expect(await scanFloorplan("home", "file")).toEqual({ ok: true, rooms: [], doors: [{ start: [25, 48], end: [35, 48] }] });
    const request = JSON.parse(fetchMock.mock.calls[0]?.[1].body ?? "{}");
    expect(request.messages[0].content[0].text).toContain("Ingen dørsving");
  });
});
