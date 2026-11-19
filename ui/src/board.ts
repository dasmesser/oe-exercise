import { TEAMS, type Team } from "../../shared/teams.ts";
import { escapeHtml } from "./html.ts";
import { renderGrid } from "./grid.ts";
import { liveBoardScript } from "./live-board.ts";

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
    .board {
      display: flex;
      align-items: flex-start;
      gap: 1.5rem;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(var(--size), 14px);
      grid-template-rows: repeat(var(--size), 14px);
      gap: 0;
      width: max-content;
      background: #c4c4c4;
      border-top: 3px solid #000;
      border-left: 3px solid #000;
    }
    .cell {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      background: #c4c4c4;
      color: #111;
      font-size: 0.55rem;
      line-height: 1;
      border-right: 1px solid #000;
      border-bottom: 1px solid #000;
    }
    .cell.major-x {
      border-right-width: 3px;
    }
    .cell.major-y {
      border-bottom-width: 3px;
    }
    .marker {
      font-weight: 700;
    }
    .marker.lost,
    .slider.lost {
      color: #8d8d8d;
    }
    .sliders {
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
      margin: 0;
      border: 0;
      padding: 0;
    }
    .refresh {
      position: fixed;
      bottom: 1rem;
      left: 50%;
      transform: translateX(-50%);
      margin: 0;
      padding: 0.35rem 0.7rem;
      background: #fff;
      border: 1px solid #222;
    }
  </style>
</head>
<body data-viewer="${escapeHtml(title)}">
  <header>
    <h1>${escapeHtml(title)}</h1>
    <p class="role">${escapeHtml(role)}</p>
  </header>
  ${renderNav(board)}
  <div class="board">
    ${renderGrid()}
    ${board.kind === "team" ? renderSliders(board.team) : ""}
  </div>
  <p id="refresh-status" class="refresh" aria-live="polite"></p>
  ${liveBoardScript(title)}
</body>
</html>`;
}

function renderSliders(viewer: Team): string {
  const switches = TEAMS.map((team) => {
    const self = team.slug === viewer.slug;
    const checked = self ? " checked" : "";
    const disabled = self ? " disabled" : "";
    return `<label class="slider" data-team="${escapeHtml(team.name)}"><input type="checkbox" data-target="${escapeHtml(team.name)}"${checked}${disabled}> ${escapeHtml(team.name)}</label>`;
  }).join("");
  return `<fieldset class="sliders"><legend>Visibility</legend>${switches}</fieldset>`;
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
