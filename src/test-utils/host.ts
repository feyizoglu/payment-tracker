import { act, useEffect, useState, type ReactNode } from "react";
import { createRequire } from "node:module";
import { vi } from "vitest";

// Mounts components for real, effects and events included, without a DOM: every host element
// becomes a component that records its props. Each test file has to mock both JSX runtimes:
//   vi.mock("react/jsx-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
//   vi.mock("react/jsx-dev-runtime", async (load) => (await import("@/test-utils/host")).hostRuntime(await load()));
// and, when it draws icons:
//   vi.mock("lucide-react", async (load) => (await import("@/test-utils/host")).noIcons(await load()));

type Props = Record<string, unknown> & { children?: unknown };
export interface HostNode {
  type: string;
  props: Props;
}

const mounted = new Map<symbol, HostNode>();
const IGNORED = new Set(["svg", "path", "rect", "circle"]);

function keepElements(child: unknown): unknown {
  if (Array.isArray(child)) return child.map(keepElements);
  return typeof child === "object" ? child : null;
}

function Host({ __type, ...props }: Props & { __type: string }) {
  const [id] = useState(() => Symbol());
  mounted.set(id, { type: __type, props });
  useEffect(() => () => void mounted.delete(id), [id]);
  return (keepElements(props.children) ?? null) as ReactNode;
}

type Jsx = (type: unknown, props: Props, ...rest: unknown[]) => unknown;

export function hostRuntime(actual: unknown): Record<string, unknown> {
  const runtime = actual as Record<string, unknown>;
  const wrap =
    (jsx: Jsx): Jsx =>
    (type, props, ...rest) =>
      typeof type === "string" ? (IGNORED.has(type) ? null : jsx(Host, { ...props, __type: type }, ...rest)) : jsx(type, props, ...rest);
  return Object.fromEntries(
    Object.entries(runtime).map(([name, value]) => [name, name.startsWith("jsx") ? wrap(value as Jsx) : value])
  );
}

export function noIcons(actual: unknown): Record<string, unknown> {
  return Object.fromEntries(Object.keys(actual as object).map((name) => [name, () => null]));
}

export function textOf(node: unknown): string {
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (!node || typeof node !== "object" || !("props" in node)) return "";
  return textOf((node as { props: Props }).props.children);
}

export const nodes = (type?: string) => [...mounted.values()].filter((n) => !type || n.type === type);
export const texts = () => nodes().map((n) => textOf(n.props.children));
export const shows = (text: string) => texts().includes(text);

function named(type: string, name: string): HostNode {
  const all = nodes(type);
  const found = all.find((n) => n.props["aria-label"] === name || textOf(n.props.children) === name) ?? all.find((n) => textOf(n.props.children).includes(name));
  if (!found) throw new Error(`no ${type} "${name}" among ${all.map((n) => n.props["aria-label"] ?? textOf(n.props.children)).join(", ")}`);
  return found;
}

export const button = (name: string) => named("button", name);

const event = (value?: string) => ({ preventDefault: () => undefined, stopPropagation: () => undefined, target: { value } });

export async function click(name: string) {
  const { disabled, onClick } = button(name).props;
  if (disabled) throw new Error(`"${name}" is disabled`);
  await run(() => (onClick as (e: unknown) => unknown)(event()));
}

// `match` picks the field by one of its props, e.g. { type: "date" }.
export function field(match: Props, at = 0): HostNode {
  const found = [...nodes("input"), ...nodes("select")].filter((n) => Object.entries(match).every(([k, v]) => n.props[k] === v))[at];
  if (!found) throw new Error(`no field ${JSON.stringify(match)}`);
  return found;
}

export async function type(match: Props, value: string, at = 0) {
  await run(() => (field(match, at).props.onChange as (e: unknown) => void)(event(value)));
}

export async function submit() {
  await run(() => (nodes("form").at(-1)!.props.onSubmit as (e: unknown) => unknown)(event()));
}

interface Root {
  render(node: ReactNode): void;
  unmount(): void;
}
let root: Root | null = null;

export async function run(action: () => unknown) {
  await act(async () => {
    await action();
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
}

export async function mount(node: ReactNode) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("window", {
    HTMLIFrameElement: class {},
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    matchMedia: () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }),
  });
  if (!root) {
    const listeners = { addEventListener: () => undefined, removeEventListener: () => undefined };
    const { createRoot } = createRequire(import.meta.url)("react-dom/client") as { createRoot: (c: unknown) => Root };
    root = createRoot({ nodeType: 1, nodeName: "DIV", tagName: "DIV", ownerDocument: { nodeType: 9, ...listeners }, ...listeners });
  }
  await run(() => root?.render(node));
}

export async function unmount() {
  await act(async () => root?.unmount());
  root = null;
  mounted.clear();
  vi.unstubAllGlobals();
}

type Handler = (url: string, init?: { method?: string; body?: string }) => unknown;

// Answers fetch with `handler`: a value is a 200 body, a Refused is an error reply.
export function stubFetch(handler: Handler) {
  const fetch = vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
    const body = await handler(url, init);
    if (body instanceof Refused) return { ok: false, json: async () => body.body };
    return { ok: true, json: async () => body };
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

export class Refused {
  constructor(readonly body: unknown = null) {}
}

export const sent = (fetch: ReturnType<typeof stubFetch>, at = -1) => {
  const call = fetch.mock.calls.filter(([, init]) => init?.method && init.method !== "GET").at(at);
  return call && { url: call[0], method: call[1]?.method, body: call[1]?.body ? JSON.parse(call[1].body) : undefined };
};
