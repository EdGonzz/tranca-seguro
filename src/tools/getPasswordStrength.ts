export type PasswordStrengthLabel = "Débil" | "Medio" | "Fuerte";
export type PasswordStrengthLevel = "weak" | "medium" | "strong";

export type PasswordStrengthResult = {
  score: number;
  level: PasswordStrengthLevel;
  label: PasswordStrengthLabel;
};

const MIN_SCORABLE_LENGTH = 8;

const STRENGTH_STYLES: Record<
  PasswordStrengthLevel,
  { className: string; color: string }
> = {
  weak: { className: "password-strength-weak", color: "red" },
  medium: { className: "password-strength-medium", color: "orange" },
  strong: { className: "password-strength-strong", color: "#28a745" },
};

export const calculatePasswordStrength = (
  length: number,
  useNumbers: boolean,
  useSymbols: boolean
): PasswordStrengthResult => {
  if (length < MIN_SCORABLE_LENGTH) {
    return { score: 0, level: "weak", label: "Débil" };
  }

  let score = 0;

  if (length >= 12) score++;
  if (length >= 16) score++;
  if (useNumbers) score++;
  if (useSymbols) score++;

  if (score <= 1) {
    return { score, level: "weak", label: "Débil" };
  }
  if (score <= 3) {
    return { score, level: "medium", label: "Medio" };
  }
  return { score, level: "strong", label: "Fuerte" };
};

export const clearPasswordStrength = (label = "No disponible"): void => {
  if (typeof document === "undefined") {
    return;
  }

  const strengthSpan = document.getElementById(
    "strength-span"
  ) as HTMLSpanElement | null;
  const passwordStrength = document.getElementById(
    "password-strength"
  ) as HTMLDivElement | null;

  if (passwordStrength) {
    passwordStrength.classList.remove(
      "password-strength-weak",
      "password-strength-medium",
      "password-strength-strong"
    );
  }

  if (strengthSpan) {
    strengthSpan.textContent = label;
    strengthSpan.style.color = "";
  }
};

export const getPasswordStrength = (
  length: number,
  useNumbers: boolean,
  useSymbols: boolean
): PasswordStrengthLabel => {
  const { level, label } = calculatePasswordStrength(
    length,
    useNumbers,
    useSymbols
  );

  if (typeof document !== "undefined") {
    const strengthSpan = document.getElementById(
      "strength-span"
    ) as HTMLSpanElement | null;
    const passwordStrength = document.getElementById(
      "password-strength"
    ) as HTMLDivElement | null;

    if (passwordStrength) {
      passwordStrength.classList.remove(
        "password-strength-weak",
        "password-strength-medium",
        "password-strength-strong"
      );
      passwordStrength.classList.add(STRENGTH_STYLES[level].className);
    }

    if (strengthSpan) {
      strengthSpan.style.color = STRENGTH_STYLES[level].color;
    }
  }

  return label;
};
