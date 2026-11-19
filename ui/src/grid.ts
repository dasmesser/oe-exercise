/** Cells per side. Report coordinates run from 0 to 100 and are scaled onto this grid. */
export const GRID_SIZE = 50;

/** 0 lands on the first cell and 100 lands on the last cell. */
export function coordinateToCell(value: number): number {
  const cell = Math.round((value / 100) * (GRID_SIZE - 1));
  return Math.min(GRID_SIZE - 1, Math.max(0, cell));
}

/** Gray area of operations. Every 5th grid line, including 0 and 50, is marked major. */
export function renderGrid(): string {
  const cellCount = GRID_SIZE * GRID_SIZE;
  const cells = Array.from({ length: cellCount }, (_, index) => {
    const column = index % GRID_SIZE;
    const row = Math.floor(index / GRID_SIZE);
    const classes = ["cell"];
    if ((column + 1) % 5 === 0) {
      classes.push("major-x");
    }
    if ((row + 1) % 5 === 0) {
      classes.push("major-y");
    }
    return `<div class="${classes.join(" ")}" role="gridcell" data-row="${row}" data-column="${column}"></div>`;
  }).join("");

  return `<div class="grid" role="grid" aria-label="Area of operations" aria-rowcount="${GRID_SIZE}" aria-colcount="${GRID_SIZE}" style="--size: ${GRID_SIZE}">${cells}</div>`;
}
