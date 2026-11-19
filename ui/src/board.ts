import { TEAMS, type Team } from "../../shared/teams";
import { escapeHtml } from "./html";
import { renderGrid } from "./grid";

export type Board =
  | { kind: "command" }
  | { kind: "team"; team: Team };

export function renderBoardPage(board: Board): string {
  const title = board.kind === "command" ? "Command" : board.team.name;
  const role = board.kind === "command" ? "Command" : "Team leader";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      color: #1a1a1a;
      background: #f3f3f3;
      font-family: "Segoe UI", Helvetica, Arial, sans-serif;
    }
    body {
      margin: 0;
      padding: 1.5rem;
    }
    header {
      margin-bottom: 1rem;
    }
    h1 {
      margin: 0 0 0.25rem;
      font-size: 1.75rem;
    }
    .role {
      margin: 0;
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 0.75rem;
      margin: 1rem 0;
    }
    nav a {
      color: inherit;
    }
    nav a[aria-current="page"] {
      font-weight: 700;
    }
    .roster {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem 1rem;
      margin: 0 0 1rem;
      padding: 0;
      list-style: none;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(var(--size), 2.25rem);
      grid-template-rows: repeat(var(--size), 2.25rem);
      gap: 1px;
      width: max-content;
      background: #000;
      outline: 1px solid #000;
    }
    .cell {
      background: #c4c4c4;
    }
  </style>
</head>
<body>
  <header>
    <h1>${escapeHtml(title)}</h1>
    <p class="role">${escapeHtml(role)}</p>
  </header>
  ${renderNav(board)}
  <section aria-label="Teams">
    <ul class="roster">
      ${TEAMS.map((team) => `<li>${escapeHtml(team.name)}</li>`).join("")}
    </ul>
  </section>
  ${renderGrid()}
</body>
</html>`;
}

function renderNav(board: Board): string {
  const commandCurrent = board.kind === "command" ? ' aria-current="page"' : "";
  const teamLinks = TEAMS.map((team) => {
    const current =
      board.kind === "team" && board.team.slug === team.slug
        ? ' aria-current="page"'
        : "";
    return `<a href="/teams/${team.slug}"${current}>${escapeHtml(team.name)}</a>`;
  }).join("");

  return `<nav aria-label="Boards"><a href="/command"${commandCurrent}>Command</a>${teamLinks}</nav>`;
}
