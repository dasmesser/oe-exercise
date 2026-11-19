import assert from "node:assert/strict";
import test from "node:test";
import { main, parseArgs, planReports, postReports, type ReportEvent } from "./emulator.ts";

function sequenced(values: number[]): () => number {
  let index = 0;
  return () => {
    const value = values[index] ?? 0.5;
    index += 1;
    return value;
  };
}

const alpha = { team: "alpha", x: 10, y: 20, speed: 3, willGetLost: false, turnsBeforeLost: 1 };

test("a team that is not marked lost reports on every turn", () => {
  const randomValues = [0, 1, 0.5, 0.5];
  const events = planReports({ turns: 2, teams: [alpha, { ...alpha, team: "bravo", x: 40, y: 50, speed: 0 }] }, sequenced(randomValues));

  assert.deepEqual(events, [
    { team: "alpha", turn: 1, x: 10, y: 20 },
    { team: "bravo", turn: 1, x: 40, y: 50 },
    { team: "alpha", turn: 2, x: 7, y: 23 },
    { team: "bravo", turn: 2, x: 40, y: 50 },
  ]);
});

test("getting lost defaults to one report, and other teams keep reporting", () => {
  const events = planReports(
    {
      turns: 3,
      teams: [
        { team: "alpha", x: 10, y: 10, speed: 3, willGetLost: true, turnsBeforeLost: 1 },
        { team: "bravo", x: 4, y: 5, speed: 0, willGetLost: false, turnsBeforeLost: 1 },
      ],
    },
    () => 0.5,
  );

  assert.deepEqual(events.map((event) => `${event.team}:${event.turn}`), ["alpha:1", "bravo:1", "bravo:2", "bravo:3"]);
  assert.deepEqual(events[0], { team: "alpha", turn: 1, x: 10, y: 10 });
});

test("a team that reports once does not move", () => {
  let calls = 0;
  const events = planReports(
    { turns: 4, teams: [{ team: "alpha", x: 10, y: 10, speed: 3, willGetLost: true, turnsBeforeLost: 1 }] },
    () => {
      calls += 1;
      return 0;
    },
  );

  assert.deepEqual(events, [{ team: "alpha", turn: 1, x: 10, y: 10 }]);
  assert.equal(calls, 0);
});

test("a lost team stops after the requested number of reports", () => {
  const events = planReports(
    {
      turns: 5,
      teams: [{ team: "charlie", x: 8, y: 9, speed: 0, willGetLost: true, turnsBeforeLost: 3 }],
    },
    () => 0.5,
  );

  assert.deepEqual(events.map((event) => event.turn), [1, 2, 3]);
});

test("movement stays inside 0 to 100 and initial coordinates are clamped", () => {
  const events = planReports(
    {
      turns: 2,
      teams: [{ team: "delta", x: -20, y: 140, speed: 5, willGetLost: false, turnsBeforeLost: 1 }],
    },
    () => 0,
  );

  assert.deepEqual(events[0], { team: "delta", turn: 1, x: 0, y: 100 });
  assert.deepEqual(events[1], { team: "delta", turn: 2, x: 0, y: 95 });
  assert.ok(events.every((event) => event.x >= 0 && event.x <= 100 && event.y >= 0 && event.y <= 100));
});

test("each axis changes by at most the speed before the boundary clamp", () => {
  const events = planReports({ turns: 4, teams: [{ ...alpha, x: 50, y: 50, speed: 3 }] }, () => 0.25);
  for (let index = 1; index < events.length; index += 1) {
    assert.ok(Math.abs(events[index].x - events[index - 1].x) <= 3);
    assert.ok(Math.abs(events[index].y - events[index - 1].y) <= 3);
  }
});

test("arguments default to staying active, and lost-after defaults to one report", () => {
  const parsed = parseArgs([
    "--turns", "4",
    "--team", "alpha", "--x", "1", "--y", "2", "--speed", "3",
    "--team", "bravo", "--x", "4", "--y", "5", "--speed", "1", "--will-get-lost",
    "--team", "echo", "--x", "6", "--y", "7", "--speed", "2", "--will-get-lost", "false",
    "--team", "hotel", "--x", "8", "--y", "9", "--speed", "0", "--lost-after", "2",
  ]);

  assert.equal(parsed.ok, true);
  if (!parsed.ok) {
    return;
  }
  assert.equal(parsed.baseUrl, "http://127.0.0.1:8787");
  assert.deepEqual(parsed.config.teams.map((team) => ({
    team: team.team,
    willGetLost: team.willGetLost,
    turnsBeforeLost: team.turnsBeforeLost,
  })), [
    { team: "alpha", willGetLost: false, turnsBeforeLost: 1 },
    { team: "bravo", willGetLost: true, turnsBeforeLost: 1 },
    { team: "echo", willGetLost: false, turnsBeforeLost: 1 },
    { team: "hotel", willGetLost: true, turnsBeforeLost: 2 },
  ]);
});

test("the emulator clears stored terminals before it posts the first report", async () => {
  const calls: string[] = [];
  await main(
    ["--turns", "1", "--base-url", "http://127.0.0.1:8787/", "--team", "alpha", "--x", "1", "--y", "2", "--speed", "0"],
    async (input, init) => {
      calls.push(`${init?.method ?? "GET"} ${String(input)}`);
      return new Response("{}", { status: 200 });
    },
  );

  assert.deepEqual(calls, [
    "POST http://127.0.0.1:8787/api/v1/emulator/reset",
    "POST http://127.0.0.1:8787/api/v1/reporting/alpha",
  ]);
});

test("the emulator posts each event to that team's ReportingAPI and stops on failure", async () => {
  const seen: Array<{ url: string; body: string }> = [];
  const events: ReportEvent[] = [
    { team: "alpha", turn: 1, x: 1, y: 2 },
    { team: "bravo", turn: 1, x: 3, y: 4 },
    { team: "charlie", turn: 1, x: 5, y: 6 },
  ];

  await assert.rejects(
    () => postReports(events, "http://127.0.0.1:8787/", async (input, init) => {
      seen.push({ url: String(input), body: String(init?.body) });
      return new Response("lost", { status: seen.length === 2 ? 409 : 200 });
    }),
    /reporting bravo on turn 1 failed: 409/,
  );

  assert.deepEqual(seen, [
    { url: "http://127.0.0.1:8787/api/v1/reporting/alpha", body: '{"x":1,"y":2}' },
    { url: "http://127.0.0.1:8787/api/v1/reporting/bravo", body: '{"x":3,"y":4}' },
  ]);
});
