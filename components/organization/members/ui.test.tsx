import { act, fireEvent, render, screen } from "@testing-library/react";
import { InlineError } from "./ui";

describe("InlineError", () => {
  it("has no button when there is nothing to retry", () => {
    render(<InlineError>Members couldn&apos;t be loaded.</InlineError>);
    expect(screen.getByRole("alert")).toHaveTextContent("Members couldn't be loaded.");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("offers Try again and shows progress until the retry settles", async () => {
    let finish: () => void = () => undefined;
    const onRetry = jest.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    render(<InlineError onRetry={onRetry}>We couldn&apos;t reach the server.</InlineError>);

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Trying again…" })).toBeDisabled();

    await act(async () => finish());
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });
});
