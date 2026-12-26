/**
 * Fills for the hexagon boards that templates and the framing place on a canvas.
 * `violet`, `cyan`, `magenta`, `indigo`, `electric` and `plum` are the same
 * gradients as the board colour picker (BOARD_HEX_COLORS in canvas-element.tsx).
 */
export const HEX = {
  violet: 'linear-gradient(135deg, #a78bfa 0%, #7c3aed 30%, #5b21b6 70%, #4c1d95 100%)',
  electric: 'linear-gradient(135deg, #c084fc 0%, #a855f7 30%, #9333ea 70%, #7e22ce 100%)',
  plum: 'linear-gradient(135deg, #6b21a8 0%, #581c87 30%, #4c1d95 70%, #3b0764 100%)',
  indigo: 'linear-gradient(135deg, #a5b4fc 0%, #818cf8 30%, #6366f1 70%, #4f46e5 100%)',
  blue: 'linear-gradient(135deg, #93c5fd 0%, #60a5fa 30%, #2563eb 70%, #1e40af 100%)',
  cyan: 'linear-gradient(135deg, #67e8f9 0%, #22d3ee 30%, #06b6d4 70%, #0891b2 100%)',
  emerald: 'linear-gradient(135deg, #6ee7b7 0%, #34d399 30%, #059669 70%, #047857 100%)',
  magenta: 'linear-gradient(135deg, #f0abfc 0%, #e879f9 30%, #d946ef 70%, #c026d3 100%)',
  pink: 'linear-gradient(135deg, #f9a8d4 0%, #ec4899 30%, #db2777 70%, #9d174d 100%)',
  /** Pink through violet to indigo: distinct from every single-hue fill above. */
  dusk: 'linear-gradient(135deg, #f472b6 0%, #a855f7 45%, #4338ca 100%)',
} as const;
