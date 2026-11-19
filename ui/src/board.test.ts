import assert from "node:assert/strict";
import test from "node:test";
import { TEAMS } from "../../shared/teams.ts";
import { renderBoardPage } from "./board.ts";

test("a team board has eight sliders and its own switch is on and disabled", () => {
  const page = renderBoardPage({ kind: "team", team: TEAMS[0] });
  const inputs = [...page.matchAll(/<input type="checkbox"[^>]*>/g)].map((match) => match[0]);
  assert.equal(inputs.length, 8);
  assert.match(inputs[0], /data-target="Alpha"/);
  assert.match(inputs[0], /checked/);
  assert.match(inputs[0], /disabled/);
  assert.equal(inputs.slice(1).some((input) => input.includes("checked") || input.includes("disabled")), false);
  assert.equal(page.includes('id="refresh-status"'), true);
  assert.equal((page.match(/role="gridcell"/g) ?? []).length, 2500);
  assert.equal((page.match(/class="[^"]*major-x/g) ?? []).length, 500);
  assert.equal((page.match(/class="[^"]*major-y/g) ?? []).length, 500);
  assert.match(page, /class="board"[\s\S]*role="grid"[\s\S]*class="sliders"/);
  assert.match(page, /\/api\/v1\/permissions[\s\S]*if \(!response\.ok\) \{[\s\S]*return;[\s\S]*await refresh\(\)/);
});

test("the command board has the grid and no sliders", () => {
  const page = renderBoardPage({ kind: "command" });
  assert.equal(page.includes("<input"), false);
  assert.equal(page.includes('data-viewer="Command"'), true);
  assert.equal((page.match(/role="gridcell"/g) ?? []).length, 2500);
  assert.equal(page.includes('class="sliders"'), false);
});
