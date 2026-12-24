// Shows the address they opened, so a typo is easy to spot.
let path = window.location.pathname;
try {
  path = decodeURIComponent(path);
} catch {
  // Not valid text: show it as it was typed.
}
const title = document.getElementById("title") as HTMLElement;
title.textContent = `Nothing at ${path.length > 32 ? `${path.slice(0, 31)}…` : path}`;
