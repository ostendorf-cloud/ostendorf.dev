// SPDX-License-Identifier: Apache-2.0

const deckHeight = 22
const deckSize = 240
const grid = [0, 1, 2]

function point(x: number, y: number, z = 0) {
  return `${((x - y) * 0.866).toFixed(1)},${((x + y) * 0.5 - z).toFixed(1)}`
}

function box(x: number, y: number, width: number, depth: number, height: number, top = 'top') {
  return [
    { face: 'left', d: `M${point(x, y + depth, height)}L${point(x + width, y + depth, height)}L${point(x + width, y + depth)}L${point(x, y + depth)}Z` },
    { face: 'right', d: `M${point(x + width, y, height)}L${point(x + width, y + depth, height)}L${point(x + width, y + depth)}L${point(x + width, y)}Z` },
    { face: top, d: `M${point(x, y, height)}L${point(x + width, y, height)}L${point(x + width, y + depth, height)}L${point(x, y + depth, height)}Z` },
  ]
}

function line(...points: string[]) {
  return { face: 'line', d: `M${points.join('L')}` }
}

function hexagon(x: number, y: number, radius: number, face: string) {
  const corners = Array.from({ length: 6 }, (_, index) => {
    const angle = index * Math.PI / 3
    return point(x + radius * Math.cos(angle), y + radius * Math.sin(angle), deckHeight)
  })
  return { face, d: `M${corners.join('L')}Z` }
}

const nodes = [[120, 120], [50, 70], [190, 60], [60, 190], [185, 185]] as const
const nodePoints = nodes.map(([x, y]) => point(x, y, deckHeight))

export const deck = box(0, 0, deckSize, deckSize, deckHeight)

export const stackDrawings = {
  infrastructure: grid.flatMap((row) => grid.flatMap((column) => {
    const x = 26 + column * 70
    const y = 26 + row * 70
    return [
      ...box(x, y, 48, 48, 34),
      ...[10, 20].map((z) => line(point(x + 6, y + 48, z), point(x + 30, y + 48, z))),
    ].map((path) => ({ ...path, transform: `translate(0 ${-deckHeight})` }))
  })),
  kubernetes: grid.flatMap((row) => grid.flatMap((column) => {
    const x = 62 + column * 58
    const y = 62 + row * 58
    return (row + column) % 2
      ? [hexagon(x, y, 24, 'line')]
      : [hexagon(x, y, 24, 'line'), hexagon(x, y, 11, 'solid')]
  })),
  software: [
    line(point(34, 34, deckHeight), point(206, 34, deckHeight), point(206, 206, deckHeight),
      point(34, 206, deckHeight), point(34, 34, deckHeight)),
    line(point(34, 64, deckHeight), point(206, 64, deckHeight)),
    ...[120, 160, 96, 140].map((width, row) =>
      line(point(56, 92 + row * 24, deckHeight), point(56 + width, 92 + row * 24, deckHeight))),
  ],
  agents: [
    ...nodePoints.slice(1).map((end) => line(nodePoints[0]!, end)),
    line(nodePoints[1]!, nodePoints[2]!),
    line(nodePoints[3]!, nodePoints[4]!),
    ...nodes.flatMap(([x, y], index) => {
      const size = index === 0 ? 30 : 17
      return box(x - size / 2, y - size / 2, size, size, size * 0.8, 'solid')
        .map((path) => ({ ...path, transform: `translate(0 ${-deckHeight})` }))
    }),
  ],
} satisfies Record<string, { face: string; d: string; transform?: string }[]>
