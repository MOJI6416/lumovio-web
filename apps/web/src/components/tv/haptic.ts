/**
 * A tick under the finger, as a remote's key clicks: a short vibration where the phone has one (Android); Safari on an
 * iPhone has no vibration, but toggling a switch control gives the system's own tick, so a hidden one is toggled
 * (Safari 18 and newer; earlier ones stay silent). Browsers allow either only inside a touch's own handler. Nothing
 * on a computer (no coarse pointer).
 */
export function tick() {
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  if (typeof navigator.vibrate === "function") {
    navigator.vibrate(8);
    return;
  }
  const label = document.createElement("label");
  label.ariaHidden = "true";
  label.style.display = "none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  label.append(input);
  document.head.append(label);
  label.click();
  label.remove();
}
