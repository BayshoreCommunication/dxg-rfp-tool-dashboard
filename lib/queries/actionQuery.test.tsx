import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { makeQueryClient } from "@/components/providers/QueryProvider";
import { useActionQuery } from "./actionQuery";

type Result = { success: boolean; data?: string[]; message?: string; status?: number };

function Names({ action }: { action: () => Promise<Result> }) {
  const { data, error, loading } = useActionQuery<string[]>(["names"], action, "Names couldn't be loaded.");
  if (loading) return <p>Loading</p>;
  if (error) return <p role="alert">{error}</p>;
  return <p>{(data ?? []).join(", ")}</p>;
}

describe("useActionQuery", () => {
  test("a revisit shows the last data at once, then the refreshed data", async () => {
    const client = makeQueryClient();
    client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, staleTime: 0 } });
    const action = jest.fn<Promise<Result>, []>().mockResolvedValueOnce({ success: true, data: ["Ada"] });
    const first = render(<QueryClientProvider client={client}><Names action={action} /></QueryClientProvider>);
    expect(screen.getByText("Loading")).toBeInTheDocument();
    expect(await screen.findByText("Ada")).toBeInTheDocument();
    first.unmount();

    let resolve: (value: Result) => void = () => {};
    action.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    render(<QueryClientProvider client={client}><Names action={action} /></QueryClientProvider>);
    // No loading state on the revisit: the cached list shows while the refresh runs.
    expect(screen.getByText("Ada")).toBeInTheDocument();
    expect(screen.queryByText("Loading")).not.toBeInTheDocument();
    await act(async () => resolve({ success: true, data: ["Ada", "Grace"] }));
    expect(await screen.findByText("Ada, Grace")).toBeInTheDocument();
    expect(action).toHaveBeenCalledTimes(2);
  });

  test("a revisit inside the fresh window makes no request", async () => {
    const client = makeQueryClient();
    const action = jest.fn<Promise<Result>, []>().mockResolvedValue({ success: true, data: ["Ada"] });
    const first = render(<QueryClientProvider client={client}><Names action={action} /></QueryClientProvider>);
    await screen.findByText("Ada");
    first.unmount();
    render(<QueryClientProvider client={client}><Names action={action} /></QueryClientProvider>);
    expect(screen.getByText("Ada")).toBeInTheDocument();
    expect(action).toHaveBeenCalledTimes(1);
  });

  test("a failed read shows the error and is not kept as data", async () => {
    const action = jest.fn<Promise<Result>, []>()
      .mockResolvedValueOnce({ success: false, status: 500, message: "boom" })
      .mockResolvedValueOnce({ success: true, data: ["Ada"] });
    const client = makeQueryClient();
    const first = render(<QueryClientProvider client={client}><Names action={action} /></QueryClientProvider>);
    expect(await screen.findByRole("alert")).toHaveTextContent("boom");
    first.unmount();
    render(<QueryClientProvider client={client}><Names action={action} /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByText("Ada")).toBeInTheDocument());
  });
});
