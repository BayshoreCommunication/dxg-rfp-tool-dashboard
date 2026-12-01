import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import UsLocationAnswerControl, { parseUsLocationText, usLocationAnswerFromText } from "./UsLocationAnswerControl";
import { searchUsCitiesAction } from "@/app/actions/conversation";

jest.mock("@/app/actions/conversation", () => ({ searchUsCitiesAction: jest.fn() }));

const search = searchUsCitiesAction as jest.MockedFunction<typeof searchUsCitiesAction>;

const found = (states: string[], suggestions: Array<{ city: string; state: string; stateName: string }> = []) => ({
  success: true as const,
  correlationId: "c",
  data: { suggestions, states },
});

const renderControl = (props: Partial<Parameters<typeof UsLocationAnswerControl>[0]> = {}) => {
  const onAnswer = jest.fn();
  render(
    <UsLocationAnswerControl
      questionId="q-location"
      initialValue={null}
      busy={false}
      submitLabel="Answer"
      submitClassName=""
      skipButton={<button type="button">Skip</button>}
      errorId="err"
      hasError={false}
      onAnswer={onAnswer}
      {...props}
    />,
  );
  return { onAnswer };
};

const city = () => screen.getByRole("combobox", { name: "City" });
const state = () => screen.getByRole("combobox", { name: "State" }) as HTMLSelectElement;
const stateValues = () => within(state()).getAllByRole("option").map((option) => (option as HTMLOptionElement).value).filter(Boolean);

beforeEach(() => search.mockReset());

describe("parsing location text", () => {
  test.each([
    ["Portland, OR", { city: "Portland", state: "OR" }],
    ["Portland, Maine", { city: "Portland", state: "ME" }],
    ["Portland", { city: "Portland", state: "" }],
    ["Winston-Salem, nc", { city: "Winston-Salem", state: "NC" }],
    ["", { city: "", state: "" }],
  ])("%s", (text, expected) => {
    expect(parseUsLocationText(text)).toEqual(expected);
  });

  test("only a city with a known state is submittable", () => {
    expect(usLocationAnswerFromText("Austin, TX")).toEqual({ city: "Austin", state: "TX" });
    expect(usLocationAnswerFromText("Austin")).toBeNull();
    expect(usLocationAnswerFromText("Paris, France")).toBeNull();
  });
});

describe("UsLocationAnswerControl", () => {
  test("lists all 50 states and DC without a network call, and Answer waits for both fields", async () => {
    search.mockResolvedValue(found([]));
    renderControl();
    expect(stateValues()).toHaveLength(51);
    expect(stateValues()).toContain("DC");
    expect(search).not.toHaveBeenCalled();
    const answer = screen.getByRole("button", { name: "Answer" });
    expect(answer).toBeDisabled();
    fireEvent.change(state(), { target: { value: "TX" } });
    expect(answer).toBeDisabled();
    fireEvent.change(city(), { target: { value: "Austin" } });
    expect(answer).toBeEnabled();
    expect(screen.getByRole("button", { name: "Skip" })).toBeEnabled();
  });

  test("a city in exactly one state preselects that state", async () => {
    search.mockResolvedValue(found(["WA"], [{ city: "Seattle", state: "WA", stateName: "Washington" }]));
    renderControl();
    fireEvent.change(city(), { target: { value: "Seattle" } });
    await waitFor(() => expect(state().value).toBe("WA"));
    expect(search).toHaveBeenCalledWith("Seattle", 8);
  });

  test("a city in several states narrows the picker to those states and asks for one", async () => {
    search.mockResolvedValue(found(["OR", "ME"]));
    renderControl();
    fireEvent.change(city(), { target: { value: "Portland" } });
    await waitFor(() => expect(stateValues()).toEqual(["OR", "ME"]));
    expect(within(state()).getByRole("option", { name: "Oregon" })).toBeInTheDocument();
    expect(within(state()).getByRole("option", { name: "Maine" })).toBeInTheDocument();
    expect(state().value).toBe("");
    expect(screen.getByText("More than one state has a place called Portland. Choose the state.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Answer" })).toBeDisabled();
  });

  test("a city that is not in the list keeps every state available", async () => {
    search.mockResolvedValue(found([]));
    renderControl();
    fireEvent.change(city(), { target: { value: "Smallville" } });
    await waitFor(() => expect(search).toHaveBeenCalledWith("Smallville", 8));
    expect(stateValues()).toHaveLength(51);
  });

  test("picking a suggestion with the keyboard sets the city and state, and submits { city, state }", async () => {
    search.mockResolvedValue(found([], [
      { city: "Portland", state: "OR", stateName: "Oregon" },
      { city: "Portland", state: "ME", stateName: "Maine" },
    ]));
    const { onAnswer } = renderControl();
    fireEvent.change(city(), { target: { value: "Portl" } });
    const listbox = await screen.findByRole("listbox", { name: "City suggestions" });
    expect(city()).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(city(), { key: "ArrowDown" });
    fireEvent.keyDown(city(), { key: "ArrowDown" });
    const options = within(listbox).getAllByRole("option");
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(city()).toHaveAttribute("aria-activedescendant", options[1].id);
    fireEvent.keyDown(city(), { key: "Enter" });
    expect(city()).toHaveValue("Portland");
    expect(state().value).toBe("ME");
    expect(city()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "Answer" }));
    expect(onAnswer).toHaveBeenCalledWith({ city: "Portland", state: "ME" });
  });

  test("clicking a suggestion picks it and Escape closes the list", async () => {
    search.mockResolvedValue(found([], [{ city: "Boise", state: "ID", stateName: "Idaho" }]));
    renderControl();
    fireEvent.change(city(), { target: { value: "Boi" } });
    await screen.findByRole("option", { name: "Boise, Idaho" });
    fireEvent.keyDown(city(), { key: "Escape" });
    expect(city()).toHaveAttribute("aria-expanded", "false");
    fireEvent.keyDown(city(), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("option", { name: "Boise, Idaho" }));
    expect(city()).toHaveValue("Boise");
    expect(state().value).toBe("ID");
  });

  test("prefills from 'City, ST' and narrows the picker for that city without opening suggestions", async () => {
    search.mockResolvedValue(found(["OR", "ME"], [{ city: "Portland", state: "OR", stateName: "Oregon" }]));
    const { onAnswer } = renderControl({ initialValue: "Portland, OR" });
    expect(city()).toHaveValue("Portland");
    expect(state().value).toBe("OR");
    await waitFor(() => expect(stateValues()).toEqual(["OR", "ME"]));
    expect(state().value).toBe("OR");
    expect(city()).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "Answer" }));
    expect(onAnswer).toHaveBeenCalledWith({ city: "Portland", state: "OR" });
  });

  test("prefills a city-only suggestion and asks for the state", async () => {
    search.mockResolvedValue(found(["OR", "ME"]));
    renderControl({ initialValue: "Portland" });
    expect(city()).toHaveValue("Portland");
    await waitFor(() => expect(stateValues()).toEqual(["OR", "ME"]));
    expect(state().value).toBe("");
    expect(screen.getByRole("button", { name: "Answer" })).toBeDisabled();
  });

  test("a failed lookup still lets the planner choose any state", async () => {
    search.mockResolvedValue({ success: false, code: "NETWORK_ERROR", message: "x", correlationId: "c" });
    renderControl();
    fireEvent.change(city(), { target: { value: "Austin" } });
    expect(await screen.findByText(/City suggestions are unavailable/)).toBeInTheDocument();
    expect(stateValues()).toHaveLength(51);
  });

  test("marks both fields invalid and points them at the card's error", () => {
    renderControl({ hasError: true });
    expect(city()).toHaveAttribute("aria-invalid", "true");
    expect(city()).toHaveAttribute("aria-describedby", "err");
    expect(state()).toHaveAttribute("aria-describedby", "err");
  });
});
