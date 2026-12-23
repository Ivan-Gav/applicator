import { describe, expect, it } from "vitest";
import { settleEach } from "./settle-each";

describe("settleEach", () => {
  it("splits the items by whether their task resolved true, keeping their order", async () => {
    const settled = await settleEach([1, 2, 3, 4], (item) => Promise.resolve(item % 2 === 0), 2);

    expect(settled).toEqual({ succeeded: [2, 4], failed: [1, 3] });
  });

  it("counts a task that rejects as failed and still runs the rest", async () => {
    const ran: string[] = [];

    const settled = await settleEach(
      ["a", "b", "c"],
      (item) => {
        ran.push(item);
        return item === "b" ? Promise.reject(new Error("refused")) : Promise.resolve(true);
      },
      1,
    );

    expect(settled).toEqual({ succeeded: ["a", "c"], failed: ["b"] });
    expect(ran).toEqual(["a", "b", "c"]);
  });

  it("runs no more tasks at once than allowed", async () => {
    let running = 0;
    let mostRunning = 0;

    await settleEach(
      Array.from({ length: 10 }, (_, index) => index),
      async () => {
        running += 1;
        mostRunning = Math.max(mostRunning, running);
        await new Promise((resolve) => setTimeout(resolve, 1));
        running -= 1;
        return true;
      },
      3,
    );

    expect(mostRunning).toBe(3);
  });

  it("settles no items without running anything", async () => {
    expect(await settleEach([], () => Promise.resolve(true), 4)).toEqual({
      succeeded: [],
      failed: [],
    });
  });
});
