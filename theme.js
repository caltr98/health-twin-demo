"use strict";

{
  const key = "health-twin-theme";
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  const page = document.documentElement;
  const toolbar = document.querySelector('meta[name="theme-color"]');

  function savedTheme() {
    try { return window.localStorage.getItem(key); }
    catch { return null; }
  }

  let choice = savedTheme();

  function preferredTheme() {
    if (choice === "light" || choice === "dark") return choice;
    return system.matches ? "dark" : "light";
  }

  function applyTheme() {
    const theme = preferredTheme();
    page.dataset.theme = theme;
    toolbar?.setAttribute("content", theme === "dark" ? "#172936" : "#ffffff");
    document.getElementById("theme-toggle")?.setAttribute("aria-pressed", String(theme === "dark"));
  }

  function toggleTheme() {
    choice = preferredTheme() === "dark" ? "light" : "dark";
    applyTheme();
    try { window.localStorage.setItem(key, choice); }
    catch { /* The choice still applies to this page when storage is disabled. */ }
  }

  function connectButton() {
    document.getElementById("theme-toggle")?.addEventListener("click", toggleTheme);
    applyTheme();
  }

  applyTheme();
  document.addEventListener("DOMContentLoaded", connectButton);
  system.addEventListener("change", applyTheme);
}
