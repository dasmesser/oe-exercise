/** Browser script for one board. Viewer is "Command" or a team name. */
export function liveBoardScript(viewer: string): string {
  return `<script>
const viewer = ${JSON.stringify(viewer)};
const statusNode = document.getElementById("refresh-status");
let refreshNumber = 0;
let secondsLeft = 10;
let timer = 0;

function coordinateToCell(value) {
  const cell = Math.round((value / 100) * 49);
  return Math.min(49, Math.max(0, cell));
}

function renderStatus() {
  statusNode.textContent = "Refresh number " + refreshNumber + ", next refresh in " + secondsLeft + " seconds";
}

function paint(locations, lost) {
  const lostTeams = new Set(lost);
  document.querySelectorAll(".cell").forEach((cell) => {
    cell.replaceChildren();
  });
  Object.entries(locations).forEach(([name, position]) => {
    if (!position || position.x == null || position.y == null) return;
    if (lostTeams.has(name) && name !== viewer) return;
    const cell = document.querySelector('.cell[data-row="' + coordinateToCell(position.y) + '"][data-column="' + coordinateToCell(position.x) + '"]');
    if (!cell) return;
    const marker = document.createElement("span");
    marker.className = "marker" + (lostTeams.has(name) && name !== viewer ? " lost" : "");
    marker.textContent = name.slice(0, 1);
    cell.append(marker);
  });
  document.querySelectorAll("[data-team]").forEach((node) => {
    const name = node.dataset.team;
    const isSelf = name === viewer;
    const targetIsLost = lostTeams.has(name) && !isSelf;
    const ownAccessesLocked = lostTeams.has(viewer) && !isSelf && node.classList.contains("slider");
    const gray = targetIsLost || ownAccessesLocked;
    node.classList.toggle("lost", Boolean(gray));
    const input = node.querySelector && node.querySelector("input");
    if (input && !isSelf) input.disabled = Boolean(gray);
  });
}

async function refresh() {
  const response = await fetch("/api/v1/querying", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ team: viewer }),
  });
  const body = await response.json();
  paint(body.locations ?? {}, body.lost ?? []);
  refreshNumber += 1;
  secondsLeft = 10;
  renderStatus();
}

function tick() {
  secondsLeft -= 1;
  if (secondsLeft <= 0) {
    refresh();
    return;
  }
  renderStatus();
}

document.querySelectorAll(".slider input").forEach((input) => {
  input.addEventListener("change", async () => {
    if (input.disabled) return;
    const payload = input.checked
      ? { Grant: viewer, VisibilityOn: input.dataset.target }
      : { Deny: viewer, VisibilityOn: input.dataset.target };
    const response = await fetch("/api/v1/permissions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      input.checked = !input.checked;
      return;
    }
    await refresh();
  });
});

window.addEventListener("pagehide", () => {
  clearInterval(timer);
  refreshNumber = 0;
  secondsLeft = 10;
  statusNode.textContent = "";
});

refresh().then(() => {
  timer = setInterval(tick, 1000);
});
</script>`;
}
