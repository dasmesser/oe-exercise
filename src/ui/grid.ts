/** Cells per side. Location reports are not on the board yet. */
export const GRID_SIZE = 12;

/** Gray area of operations with thin black lines. Cells are empty in this slice. */
export function renderGrid(): string {
  const cellCount = GRID_SIZE * GRID_SIZE;
  const cells = Array.from({ length: cellCount }, (_, index) => {
    const column = index % GRID_SIZE;
    const row = Math.floor(index / GRID_SIZE);
    return `<div class="cell" role="gridcell" data-row="${row}" data-column="${column}"></div>`;
  }).join("");

  return `<div class="grid" role="grid" aria-label="Area of operations" aria-rowcount="${GRID_SIZE}" aria-colcount="${GRID_SIZE}" style="--size: ${GRID_SIZE}">${cells}</div>`;
}
