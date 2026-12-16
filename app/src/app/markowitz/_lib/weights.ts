export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

/** True if the weights table shows this weight as 0.00%. Such an asset counts as not being in the portfolio. */
export const isZeroWeight = (weight: number): boolean => roundTo(weight, 4) === 0
