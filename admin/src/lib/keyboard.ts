/** Keeps sheets above the phone's keyboard, by setting --keyboard to its height. */
export function trackKeyboard() {
  const view = window.visualViewport;
  if (!view) return;
  const update = () => {
    const height = Math.max(0, window.innerHeight - view.height - view.offsetTop);
    // Pinch-zooming also shrinks the viewport, but that isn't a keyboard.
    document.documentElement.style.setProperty("--keyboard", view.scale > 1.01 ? "0px" : `${Math.round(height)}px`);
  };
  view.addEventListener("resize", update);
  view.addEventListener("scroll", update);
}
