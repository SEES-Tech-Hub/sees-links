const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const MESSAGES: Record<string, string> = {
  wrong: "Wrong email or password.",
  slow_down: "Too many tries. Wait a minute, then try again.",
};

const problem = MESSAGES[new URLSearchParams(window.location.search).get("error") ?? ""];
if (problem) {
  byId("problem").textContent = problem;
  byId("problem").classList.remove("hidden");
  // So a refresh doesn't show an old error.
  window.history.replaceState(null, "", "/");
}

const password = byId<HTMLInputElement>("password");
const show = byId<HTMLButtonElement>("show");
show.hidden = false;
show.addEventListener("click", () => {
  const hidden = password.type === "password";
  password.type = hidden ? "text" : "password";
  show.setAttribute("aria-pressed", String(hidden));
  show.setAttribute("aria-label", hidden ? "Hide password" : "Show password");
  password.focus();
});

const submit = byId<HTMLButtonElement>("submit");
const label = submit.querySelector("span") as HTMLElement;
byId("login").addEventListener("submit", () => {
  submit.disabled = true;
  label.textContent = "Logging in…";
});
// Coming back with the browser's back button can restore the disabled button.
window.addEventListener("pageshow", () => {
  submit.disabled = false;
  label.textContent = "Log in";
});
