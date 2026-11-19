import { spawn, type ChildProcess } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";

const baseUrl = "http://127.0.0.1:8792";
const teams = [
  { slug: "alpha", name: "Alpha", x: "10", y: "12", speed: "25" },
  { slug: "bravo", name: "Bravo", x: "82", y: "16", speed: "25" },
  { slug: "charlie", name: "Charlie", x: "50", y: "50", speed: "25" },
  { slug: "delta", name: "Delta", x: "18", y: "78", speed: "25" },
  { slug: "echo", name: "Echo", x: "72", y: "80", speed: "25" },
  { slug: "foxtrot", name: "Foxtrot", x: "36", y: "22", speed: "25" },
  { slug: "golf", name: "Golf", x: "88", y: "58", speed: "25" },
  { slug: "hotel", name: "Hotel", x: "14", y: "46", speed: "25" },
];

let emulator: ChildProcess | undefined;

test.beforeAll(() => {
  const args = [
    "--experimental-strip-types",
    "backend/terminal-emulator/run.ts",
    "--turns",
    "30",
    "--interval-ms",
    "1000",
    "--base-url",
    baseUrl,
  ];
  for (const team of teams) {
    args.push("--team", team.slug, "--x", team.x, "--y", team.y, "--speed", team.speed);
  }
  emulator = spawn(process.execPath, args, { cwd: process.cwd(), stdio: "ignore" });
});

test.afterAll(() => {
  emulator?.kill("SIGTERM");
});

test("command positions change on refresh, and a team can request more access", async ({ page }) => {
  await page.goto("/command");
  await expect(page.locator(".marker").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("#refresh-status")).toContainText("Refresh number 1,");
  const first = await markerPositions(page);

  await expect(page.locator("#refresh-status")).toContainText("Refresh number 2,", { timeout: 20_000 });
  const second = await markerPositions(page);
  expect(second).not.toEqual(first);

  for (const team of teams) {
    await page.goto(`/teams/${team.slug}`);
    await expect(page.locator("#refresh-status")).toContainText("Refresh number 1,");
    const self = page.locator(`input[data-target="${team.name}"]`);
    await expect(self).toBeChecked();
    await expect(self).toBeDisabled();
    for (const other of teams) {
      if (other.slug === team.slug) {
        continue;
      }
      const box = page.locator(`input[data-target="${other.name}"]`);
      await expect(box).not.toBeChecked();
      await expect(box).toBeEnabled();
    }
  }

  await page.goto("/teams/alpha");
  await expect(page.locator("#refresh-status")).toContainText("Refresh number 1,");
  const permissions = page.waitForRequest(
    (request) => request.method() === "POST" && request.url().includes("/api/v1/permissions"),
  );
  const querying = page.waitForRequest(
    (request) => request.method() === "POST" && request.url().includes("/api/v1/querying"),
  );
  await page.locator('input[data-target="Bravo"]').check();
  const permissionRequest = await permissions;
  const queryRequest = await querying;

  expect(permissionRequest.postData()).toContain('"Grant":"Alpha"');
  expect(permissionRequest.postData()).toContain('"VisibilityOn":"Bravo"');
  expect(queryRequest.postData()).toContain('"team":"Alpha"');
  await expect(page.locator(".marker", { hasText: "B" })).toBeVisible();
});

async function markerPositions(page: Page): Promise<Record<string, string>> {
  return page.locator(".marker").evaluateAll((nodes) => {
    const positions: Record<string, string> = {};
    for (const node of nodes) {
      const cell = node.closest("[data-row]");
      const letter = node.textContent ?? "";
      if (!cell || letter.length === 0) {
        continue;
      }
      positions[letter] = `${cell.getAttribute("data-row")},${cell.getAttribute("data-column")}`;
    }
    return positions;
  });
}
