import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "./toast";

type MockElement = {
  id: string;
  className: string;
  textContent: string | null;
  attributes: Map<string, string>;
  children: MockElement[];
  listeners: Map<string, Array<() => void>>;
  classList: {
    add: (name: string) => void;
    remove: (name: string) => void;
  };
  setAttribute: (name: string, value: string) => void;
  getAttribute: (name: string) => string | null;
  hasAttribute: (name: string) => boolean;
  appendChild: (child: MockElement) => MockElement;
  addEventListener: (event: string, listener: () => void) => void;
  remove: () => void;
};

function createMockElement(): MockElement {
  const classes = new Set<string>();
  const attributes = new Map<string, string>();
  const children: MockElement[] = [];
  const listeners = new Map<string, Array<() => void>>();

  const element: MockElement = {
    id: "",
    className: "",
    textContent: null,
    attributes,
    children,
    listeners,
    classList: {
      add: (name: string) => classes.add(name),
      remove: (name: string) => classes.delete(name),
    },
    setAttribute: (name: string, value: string) => {
      attributes.set(name, value);
    },
    getAttribute: (name: string) => attributes.get(name) ?? null,
    hasAttribute: (name: string) => attributes.has(name),
    appendChild: (child: MockElement) => {
      children.push(child);
      return child;
    },
    addEventListener: (event: string, listener: () => void) => {
      const existing = listeners.get(event) ?? [];
      existing.push(listener);
      listeners.set(event, existing);
    },
    remove: () => {
      // Marked removed when parent removes it in test assertions
    },
  };

  return element;
}

function setupMockDocument() {
  const bodyChildren: MockElement[] = [];

  const body = {
    appendChild: (child: MockElement) => {
      bodyChildren.push(child);
      return child;
    },
  };

  const mockDocument = {
    body,
    getElementById: (id: string) =>
      bodyChildren.find((el) => el.id === id) ?? null,
    createElement: () => {
      const el = createMockElement();
      el.remove = () => {
        const containerIdx = bodyChildren.indexOf(el);
        if (containerIdx !== -1) {
          bodyChildren.splice(containerIdx, 1);
        }
        for (const parent of bodyChildren) {
          const childIdx = parent.children.indexOf(el);
          if (childIdx !== -1) {
            parent.children.splice(childIdx, 1);
          }
        }
      };
      return el;
    },
  };

  vi.stubGlobal("document", mockDocument);
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 0;
  });

  return { bodyChildren };
}

describe("toast", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("announces error toasts with role='alert' and aria-live='assertive'", () => {
    vi.useFakeTimers();
    const { bodyChildren } = setupMockDocument();

    toast({
      message: "No se pudo generar una contraseña segura en este navegador",
      type: "error",
    });

    const container = bodyChildren[0];
    expect(container.id).toBe("toast-container");
    expect(container.getAttribute("aria-live")).toBe("polite");
    expect(container.getAttribute("aria-atomic")).toBe("false");

    const toastEl = container.children[0];
    expect(toastEl.className).toBe("toast toast-error");
    expect(toastEl.getAttribute("role")).toBe("alert");
    expect(toastEl.getAttribute("aria-live")).toBe("assertive");
    expect(toastEl.getAttribute("aria-atomic")).toBe("true");
    expect(toastEl.textContent).toBe(
      "No se pudo generar una contraseña segura en este navegador"
    );
  });

  it("announces info and success toasts with role='status' and keeps #toast-container persistent", () => {
    vi.useFakeTimers();
    const { bodyChildren } = setupMockDocument();

    toast({ message: "Contraseña Generada", type: "success", duration: 1000 });

    const container = bodyChildren[0];
    const toastEl = container.children[0];
    expect(toastEl.getAttribute("role")).toBe("status");
    expect(toastEl.getAttribute("aria-live")).toBe("polite");
    expect(toastEl.getAttribute("aria-atomic")).toBe("true");

    vi.advanceTimersByTime(1000);
    for (const listener of toastEl.listeners.get("transitionend") ?? []) {
      listener();
    }

    expect(container.children).toHaveLength(0);
    expect(bodyChildren).toContain(container);
  });
});
