/* Accounts made by Google or Microsoft sign-in may have no password their owner knows. The
   backend says so after the email step (discover answers "social", or "password" with
   `providers` for an older account it can't be sure of) and when a password fails on such an
   account (401 USE_LINKED_PROVIDER with `providers`). Auth.js carries only a code string from
   authorize() to the action, so the providers ride in the code: USE_LINKED_PROVIDER:google. */
export type LinkedProvider = "google" | "microsoft";

export const USE_LINKED_PROVIDER = "USE_LINKED_PROVIDER";

const KNOWN: readonly LinkedProvider[] = ["google", "microsoft"];

/** Keeps only providers this page can offer, in a fixed order, without repeats. */
export const parseLinkedProviders = (value: unknown): LinkedProvider[] => {
  if (!Array.isArray(value)) return [];
  return KNOWN.filter((provider) => value.includes(provider));
};

export const linkedProviderCode = (providers: LinkedProvider[]): string =>
  providers.length ? `${USE_LINKED_PROVIDER}:${providers.join(",")}` : USE_LINKED_PROVIDER;

/** The providers carried by a USE_LINKED_PROVIDER code, or null for any other code. */
export const readLinkedProviderCode = (code: string | null | undefined): LinkedProvider[] | null => {
  if (!code) return null;
  if (code === USE_LINKED_PROVIDER) return [];
  if (!code.startsWith(`${USE_LINKED_PROVIDER}:`)) return null;
  return parseLinkedProviders(code.slice(USE_LINKED_PROVIDER.length + 1).split(","));
};

const LABEL: Record<LinkedProvider, string> = { google: "Google", microsoft: "Microsoft" };

/** "Google", "Microsoft", or "Google or Microsoft" when none or both are known. */
export const linkedProviderNames = (providers: LinkedProvider[]): string =>
  (providers.length ? providers : KNOWN).map((provider) => LABEL[provider]).join(" or ");

/** Never says the password is incorrect: the account may never have had one. */
export const linkedProviderMessage = (providers: LinkedProvider[]): string => {
  const names = linkedProviderNames(providers);
  return `This account is set up for ${names} sign-in. Continue with ${names}, or use Forgot password to set a password.`;
};
