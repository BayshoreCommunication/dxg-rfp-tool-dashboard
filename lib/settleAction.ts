// A server action call can reject on the client (a new deploy, an aborted
// request, a 500 from the action endpoint) instead of resolving to
// { success: false }. Loaders that only clear their spinner on a resolved
// result then spin forever, so they await through this instead.
export type SettledFailure = {
  success: false;
  message: string;
  code?: string;
  status?: number;
  data?: undefined;
  details?: undefined;
};

export const settleAction = async <T>(
  call: () => Promise<T>,
  message: string,
): Promise<T | SettledFailure> => {
  try {
    return await call();
  } catch {
    return { success: false, message, code: "ACTION_FAILED" };
  }
};
