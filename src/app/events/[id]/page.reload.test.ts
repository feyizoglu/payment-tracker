import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { act, createElement } from "react";

type Child = { onChanged: () => void };
type Node = { type: string; props: Record<string, unknown> };

const host = vi.hoisted(() => {
  const nodes: Node[] = [];
  const keep = (c: unknown): unknown =>
    Array.isArray(c) ? c.map(keep) : typeof c === "string" || typeof c === "number" ? null : c;
  const Host = ({ __type, ...props }: { __type: string; children?: unknown }) => {
    nodes.push({ type: __type, props });
    return keep(props.children) ?? null;
  };
  const wrap =
    (fn: (...args: unknown[]) => unknown) =>
    (type: unknown, props: Record<string, unknown>, ...rest: unknown[]) =>
      typeof type === "string" ? fn(Host, { ...props, __type: type }, ...rest) : fn(type, props, ...rest);
  return { nodes, wrap, participants: null as Child | null, mounted: false };
});

vi.mock("react/jsx-runtime", async (importOriginal) => {
  const actual = await importOriginal<Record<string, (...args: unknown[]) => unknown>>();
  return { ...actual, jsx: host.wrap(actual.jsx), jsxs: host.wrap(actual.jsxs) };
});
vi.mock("react/jsx-dev-runtime", async (importOriginal) => {
  const actual = await importOriginal<Record<string, (...args: unknown[]) => unknown>>();
  return { ...actual, jsxDEV: host.wrap(actual.jsxDEV) };
});
const router = vi.hoisted(() => ({ push: () => undefined, replace: () => undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => router, useParams: () => ({ id: "e1" }) }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { id: "u1" } }, status: "authenticated" }) }));
vi.mock("next/link", () => ({ default: () => null }));
vi.mock("lucide-react", () => ({ ArrowLeft: () => null, Pencil: () => null, Plus: () => null, Trash2: () => null }));
vi.mock("@/components/SiteHeader", () => ({ default: () => null }));
vi.mock("@/components/events/ExpenseForm", () => ({ default: () => null }));
vi.mock("@/components/events/SettleUp", () => ({ default: () => null }));
vi.mock("@/components/events/Participants", async () => {
  const { useEffect } = await import("react");
  return {
    default: function Participants(props: Child) {
      host.participants = props;
      useEffect(() => {
        host.mounted = true;
        return () => {
          host.mounted = false;
        };
      }, []);
      return null;
    },
  };
});

import { LanguageProvider } from "@/lib/i18n";
import EventPage from "./page";

const { createRoot } = createRequire(import.meta.url)("react-dom/client") as {
  createRoot: (container: unknown) => { render(node: unknown): void; unmount(): void };
};
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const trip = {
  id: "e1", name: "Trip", event_date: null, created_by: "u1", status: "open", created_at: "",
  participants: [], expenses: [], settlements: [],
};
const ok = () => new Response(JSON.stringify(trip), { status: 200 });
const fetchMock = vi.fn(async () => ok());
let root: ReturnType<typeof createRoot> | null = null;

// Only what the last render put on screen: every step below starts from an empty list.
const shows = (text: string) => host.nodes.some((n) => n.props.children === text);
async function reload(answer: () => Response | Promise<never>) {
  fetchMock.mockImplementationOnce(async () => answer());
  host.nodes.length = 0;
  await act(async () => host.participants?.onChanged());
}

beforeEach(async () => {
  vi.stubGlobal("window", { HTMLIFrameElement: class {} });
  vi.stubGlobal("fetch", fetchMock);
  host.nodes.length = 0;
  const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
  root = createRoot({ nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners });
  await act(async () => root?.render(createElement(LanguageProvider, { initialLang: "en" }, createElement(EventPage))));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  vi.unstubAllGlobals();
});

describe("event page reload", () => {
  it.each([
    ["a server error", () => new Response("{}", { status: 500 })],
    ["a lost connection", () => Promise.reject(new Error("offline"))],
  ])("keeps the event and its forms on screen after %s", async (_name, answer) => {
    expect(host.mounted).toBe(true);
    await reload(answer);
    expect(host.mounted).toBe(true);
    expect(shows("Trip")).toBe(true);
    expect(shows("Could not load")).toBe(true);
  });

  it("drops the load error once a retry works", async () => {
    await reload(() => new Response("{}", { status: 500 }));
    const retry = host.nodes.findLast((n) => n.type === "button" && n.props.children === "Try again");
    host.nodes.length = 0;
    await act(async () => (retry?.props as { onClick: () => void }).onClick());
    expect(shows("Trip")).toBe(true);
    expect(shows("Could not load")).toBe(false);
  });

  it("still replaces an event the person can no longer see", async () => {
    await reload(() => new Response("{}", { status: 404 }));
    expect(host.mounted).toBe(false);
  });
});
