import '@testing-library/jest-dom'
import { TextDecoder, TextEncoder } from "node:util";
import { ReadableStream } from "node:stream/web";

// jsdom has no dialog top layer. Model open/close for component tests;
// real-browser tests cover native focus containment and Escape behavior.
if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
}

// Feature gates default to on under test so suites exercise real behaviour; a
// test that cares about a closed gate sets the flag itself.
process.env.NEXT_PUBLIC_CONVERSATION_EXTRACTION_ENABLED = 'true'

Object.defineProperty(globalThis, "TextEncoder", {
  configurable: true,
  value: TextEncoder,
});
Object.defineProperty(globalThis, "TextDecoder", {
  configurable: true,
  value: TextDecoder,
});
Object.defineProperty(globalThis, "ReadableStream", {
  configurable: true,
  value: ReadableStream,
});

// Sections read through React Query (lib/queries/actionQuery.ts). Every render in a test gets its
// own empty cache, so one test's data never shows up in the next and each test sees a first visit.
jest.mock("@testing-library/react", () => {
  const actual = jest.requireActual("@testing-library/react");
  const React = jest.requireActual("react");
  const { QueryClient, QueryClientProvider } = jest.requireActual("@tanstack/react-query");
  const withQueryClient = (options: Record<string, unknown> = {}) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
    const Outer = (options.wrapper as React.ComponentType<{ children: React.ReactNode }>) ?? React.Fragment;
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client }, React.createElement(Outer, null, children));
    return { ...options, wrapper };
  };
  return {
    ...actual,
    render: (ui: React.ReactElement, options?: Record<string, unknown>) => actual.render(ui, withQueryClient(options)),
    renderHook: (hook: unknown, options?: Record<string, unknown>) => actual.renderHook(hook, withQueryClient(options)),
  };
});
