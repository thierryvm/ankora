const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/** Tab goes around the open window instead of reaching the page behind it. */
export function keepFocusInside(event: KeyboardEvent, panel: HTMLElement) {
  const targets = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) => element.offsetParent !== null
  );
  const first = targets[0];
  const last = targets[targets.length - 1];
  if (!first || !last) return;
  const current = document.activeElement;
  if (!panel.contains(current)) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && (current === first || current === panel)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && current === last) {
    event.preventDefault();
    first.focus();
  }
}
