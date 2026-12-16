import { afterEach, describe, expect, it } from "vitest";
import {
  calculatePasswordStrength,
  clearPasswordStrength,
  getPasswordStrength,
  type PasswordStrengthLabel,
} from "./getPasswordStrength";

const LABEL_RANK: Record<PasswordStrengthLabel, number> = {
  Débil: 0,
  Medio: 1,
  Fuerte: 2,
};

describe("calculatePasswordStrength", () => {
  it("returns the minimum strength for empty or very short passwords", () => {
    const baseline = calculatePasswordStrength(0, false, false);

    for (const length of [0, 1, 3, 5, 7]) {
      for (const useNumbers of [false, true]) {
        for (const useSymbols of [false, true]) {
          const result = calculatePasswordStrength(
            length,
            useNumbers,
            useSymbols
          );
          expect(result.score).toBe(baseline.score);
          expect(result.label).toBe("Débil");
        }
      }
    }
  });

  it("increases score when adding character classes", () => {
    for (const length of [8, 12, 16, 24]) {
      const lettersOnly = calculatePasswordStrength(length, false, false);
      const withNumbers = calculatePasswordStrength(length, true, false);
      const withSymbols = calculatePasswordStrength(length, false, true);
      const withBoth = calculatePasswordStrength(length, true, true);

      expect(withNumbers.score).toBeGreaterThan(lettersOnly.score);
      expect(withSymbols.score).toBeGreaterThan(lettersOnly.score);
      expect(withBoth.score).toBeGreaterThan(withNumbers.score);
      expect(withBoth.score).toBeGreaterThan(withSymbols.score);
      expect(LABEL_RANK[withBoth.label]).toBeGreaterThanOrEqual(
        LABEL_RANK[lettersOnly.label]
      );
    }
  });

  it("never decreases score or rank when lengthening a password", () => {
    const optionCombos: Array<[boolean, boolean]> = [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ];

    for (const [useNumbers, useSymbols] of optionCombos) {
      let previous = calculatePasswordStrength(0, useNumbers, useSymbols);

      for (let length = 1; length <= 40; length++) {
        const current = calculatePasswordStrength(
          length,
          useNumbers,
          useSymbols
        );

        expect(current.score).toBeGreaterThanOrEqual(previous.score);
        expect(LABEL_RANK[current.label]).toBeGreaterThanOrEqual(
          LABEL_RANK[previous.label]
        );
        previous = current;
      }

      const shortScore = calculatePasswordStrength(
        8,
        useNumbers,
        useSymbols
      ).score;
      const longScore = calculatePasswordStrength(
        20,
        useNumbers,
        useSymbols
      ).score;
      expect(longScore).toBeGreaterThan(shortScore);
    }
  });
});

describe("getPasswordStrength", () => {
  const originalDocument = globalThis.document;

  afterEach(() => {
    if (originalDocument === undefined) {
      delete (globalThis as { document?: Document }).document;
    } else {
      globalThis.document = originalDocument;
    }
  });

  it("returns monotonic strength labels without requiring a DOM", () => {
    const empty = getPasswordStrength(0, true, true);
    const short = getPasswordStrength(8, false, false);
    const medium = getPasswordStrength(12, true, false);
    const strong = getPasswordStrength(16, true, true);

    expect(empty).toBe("Débil");
    expect(LABEL_RANK[short]).toBeLessThanOrEqual(LABEL_RANK[medium]);
    expect(LABEL_RANK[medium]).toBeLessThanOrEqual(LABEL_RANK[strong]);
    expect(LABEL_RANK[strong]).toBeGreaterThan(LABEL_RANK[empty]);
  });

  it("clears previous strength classes when transitioning strength levels in the DOM", () => {
    const classes = new Set<string>();
    const strengthSpan = { textContent: "", style: { color: "" } };
    const passwordStrength = {
      classList: {
        add: (...names: string[]) => names.forEach((n) => classes.add(n)),
        remove: (...names: string[]) => names.forEach((n) => classes.delete(n)),
      },
    };

    (globalThis as unknown as { document: unknown }).document = {
      getElementById: (id: string) => {
        if (id === "strength-span") return strengthSpan;
        if (id === "password-strength") return passwordStrength;
        return null;
      },
    };

    expect(getPasswordStrength(8, false, false)).toBe("Débil");
    expect([...classes]).toEqual(["password-strength-weak"]);

    expect(getPasswordStrength(12, true, false)).toBe("Medio");
    expect([...classes]).toEqual(["password-strength-medium"]);

    expect(getPasswordStrength(16, true, true)).toBe("Fuerte");
    expect([...classes]).toEqual(["password-strength-strong"]);

    clearPasswordStrength();
    expect([...classes]).toEqual([]);
    expect(strengthSpan.style.color).toBe("");
    expect(strengthSpan.textContent).toBe("No disponible");
  });
});
