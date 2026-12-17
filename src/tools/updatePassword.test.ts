import { afterEach, describe, expect, it, vi } from "vitest";
import { updatePassword } from "./updatePassword";

function createMockDom({
  length = "16",
  useNumbers = true,
  useSymbols = true,
  initialPassword = "",
  initialStrengthLabel = "—",
  initialClasses = [] as string[],
} = {}) {
  const classes = new Set<string>(initialClasses);
  const generatedPassword = { value: initialPassword };
  const passwordLength = { value: length };
  const includeNumbers = { checked: useNumbers };
  const includeSpecial = { checked: useSymbols };
  const strengthSpan = {
    textContent: initialStrengthLabel,
    style: { color: "" },
  };
  const passwordStrength = {
    classList: {
      add: (...names: string[]) => names.forEach((name) => classes.add(name)),
      remove: (...names: string[]) =>
        names.forEach((name) => classes.delete(name)),
    },
  };

  vi.stubGlobal("document", {
    getElementById: (id: string) => {
      switch (id) {
        case "generated-password":
          return generatedPassword;
        case "password-length":
          return passwordLength;
        case "include-numbers":
          return includeNumbers;
        case "include-special":
          return includeSpecial;
        case "strength-span":
          return strengthSpan;
        case "password-strength":
          return passwordStrength;
        default:
          return null;
      }
    },
  });

  return {
    classes,
    generatedPassword,
    strengthSpan,
  };
}

describe("updatePassword", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("populates password and strength indicator when Web Crypto API is available", () => {
    const dom = createMockDom({
      length: "16",
      useNumbers: true,
      useSymbols: true,
    });

    const ok = updatePassword();

    expect(ok).toBe(true);
    expect(dom.generatedPassword.value).toHaveLength(16);
    expect(dom.strengthSpan.textContent).toBe("Fuerte");
    expect([...dom.classes]).toEqual(["password-strength-strong"]);
  });

  it("clears output and strength indicator when Web Crypto API is unavailable", () => {
    const mathRandomSpy = vi.spyOn(Math, "random");
    const dom = createMockDom({
      initialPassword: "stale-password",
      initialStrengthLabel: "Fuerte",
      initialClasses: ["password-strength-strong"],
    });
    vi.stubGlobal("crypto", undefined);

    const ok = updatePassword();

    expect(ok).toBe(false);
    expect(dom.generatedPassword.value).toBe("");
    expect(dom.strengthSpan.textContent).toBe("No disponible");
    expect(dom.strengthSpan.style.color).toBe("");
    expect([...dom.classes]).toEqual([]);
    expect(mathRandomSpy).not.toHaveBeenCalled();
  });

  it("returns false cleanly when DOM is unavailable", () => {
    vi.stubGlobal("document", undefined);

    expect(updatePassword()).toBe(false);
  });
});
