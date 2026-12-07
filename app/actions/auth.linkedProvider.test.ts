/** @jest-environment node */

jest.mock("next-auth", () => ({
  CredentialsSignin: class CredentialsSignin extends Error {
    code = "credentials";
  },
}));
jest.mock("qrcode", () => ({}));
jest.mock("@/lib/server/backendClient", () => ({ authenticatedBackendFetch: jest.fn() }));
jest.mock("@/lib/server/backendLogout", () => ({ revokeCurrentBackendSession: jest.fn() }));
jest.mock("@/auth", () => ({ signIn: jest.fn(), signOut: jest.fn() }));
jest.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9" }) }));
jest.mock("@/lib/authRefresh", () => ({
  AUTH_API_ORIGIN: "http://api.test",
  authBffHeaders: () => ({}),
  fetchWithTimeout: jest.fn(),
}));
jest.mock("@/lib/server/twoFactorPending", () => ({
  captureSignInOutcome: jest.fn(),
}));

import { CredentialsSignin } from "next-auth";
import { fetchWithTimeout } from "@/lib/authRefresh";
import { captureSignInOutcome } from "@/lib/server/twoFactorPending";
import { discoverSignInMethodAction, signInAction } from "./auth";

const mockedFetch = jest.mocked(fetchWithTimeout);
const mockedCapture = jest.mocked(captureSignInOutcome);
const answer = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

const refusedWith = (code: string) => {
  const error = new CredentialsSignin();
  error.code = code;
  mockedCapture.mockResolvedValueOnce({ error, outcome: {} } as never);
};

describe("sign-in actions and linked providers", () => {
  beforeEach(() => {
    mockedFetch.mockReset();
    mockedCapture.mockReset();
  });

  test("discover passes on social with its providers", async () => {
    mockedFetch.mockResolvedValueOnce(answer(200, { success: true, method: "social", providers: ["google", "okta"] }));
    await expect(discoverSignInMethodAction("pat@gmail.test")).resolves.toEqual({
      success: true,
      method: "social",
      providers: ["google"],
    });
  });

  test("discover from a backend without the change still means the password form", async () => {
    mockedFetch.mockResolvedValueOnce(answer(200, { success: true, method: "password" }));
    await expect(discoverSignInMethodAction("pat@gmail.test")).resolves.toEqual({ success: true, method: "password" });
    mockedFetch.mockResolvedValueOnce(answer(200, { success: true, method: "something-new" }));
    await expect(discoverSignInMethodAction("pat@gmail.test")).resolves.toEqual({ success: true, method: "password" });
  });

  test("a password refused for a linked account names the provider and never says incorrect", async () => {
    refusedWith("USE_LINKED_PROVIDER:microsoft");
    const result = await signInAction("sam@outlook.test", "guess");
    expect(result).toMatchObject({ success: false, code: "USE_LINKED_PROVIDER", providers: ["microsoft"] });
    expect(result.message).toMatch(/Continue with Microsoft/);
    expect(result.message).not.toMatch(/incorrect/i);
  });

  test("a plain wrong password is unchanged", async () => {
    refusedWith("WRONG_PASSWORD");
    await expect(signInAction("pat@acme.test", "guess")).resolves.toEqual({
      success: false,
      code: "WRONG_PASSWORD",
      message: "Incorrect password. Please try again.",
    });
  });
});
