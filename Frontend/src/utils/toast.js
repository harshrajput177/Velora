const TOAST_EVENT = "velora:toast";

export const toast = {
  show(message, type = "success") {
    if (typeof window === "undefined" || !message) return;
    window.dispatchEvent(
      new CustomEvent(TOAST_EVENT, { detail: { message, type } })
    );
  },
  success(message) {
    this.show(message, "success");
  },
  error(message) {
    this.show(message, "error");
  },
  info(message) {
    this.show(message, "info");
  }
};

export const VELORA_TOAST_EVENT = TOAST_EVENT;
