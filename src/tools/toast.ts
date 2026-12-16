type ToastOptions = {
  /** Message to display */
  message: string;
  /** Duration in ms (default 3000) */
  duration?: number;
  /** Type for styling: 'info' | 'success' | 'error' */
  type?: "info" | "success" | "error";
};

/**
 * Shows a toast notification.
 * The function creates a container (if missing), builds a toast element,
 * applies appropriate classes, and removes it after the specified duration.
 */
export function toast({
  message,
  duration = 3000,
  type = "info",
}: ToastOptions): void {
  // Ensure a persistent live-region container exists
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.setAttribute("aria-live", "polite");
    container.setAttribute("aria-atomic", "false");
    container.setAttribute("aria-relevant", "additions text");
    document.body.appendChild(container);
  } else {
    if (!container.hasAttribute("aria-live")) {
      container.setAttribute("aria-live", "polite");
    }
    if (!container.hasAttribute("aria-atomic")) {
      container.setAttribute("aria-atomic", "false");
    }
    if (!container.hasAttribute("aria-relevant")) {
      container.setAttribute("aria-relevant", "additions text");
    }
  }

  const toastEl = document.createElement("div");
  toastEl.className = `toast toast-${type}`;
  toastEl.setAttribute("role", type === "error" ? "alert" : "status");
  toastEl.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
  toastEl.setAttribute("aria-atomic", "true");
  toastEl.textContent = message;
  container.appendChild(toastEl);

  // Trigger CSS animation (fade‑in)
  requestAnimationFrame(() => {
    toastEl.classList.add("show");
  });

  // Auto‑remove toast after duration while keeping the live-region container persistent
  setTimeout(() => {
    toastEl.classList.remove("show");
    // Wait for transition end before removing from DOM
    toastEl.addEventListener("transitionend", () => {
      toastEl.remove();
    });
  }, duration);
}
