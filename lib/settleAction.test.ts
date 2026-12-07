import { settleAction } from "./settleAction";

describe("settleAction", () => {
  test("passes a resolved result through untouched", async () => {
    const result = { success: true as const, data: 3 };
    await expect(settleAction(async () => result, "x")).resolves.toBe(result);
  });

  test("turns a rejected call into a failure with the given message", async () => {
    await expect(
      settleAction(async () => {
        throw new Error("Failed to fetch");
      }, "Teams couldn't be loaded."),
    ).resolves.toEqual({
      success: false,
      message: "Teams couldn't be loaded.",
      code: "ACTION_FAILED",
    });
  });
});
