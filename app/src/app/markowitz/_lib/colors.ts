import type { AssetInfo } from '~/utils/assetInfo'

/**
 * One color per GICS sector (the `sector` field of the API's asset details), so an asset has the same color everywhere on the page.
 *
 * The sectors are grouped the way Morningstar groups them into "super sectors", and each group has one family of hues:
 * sensitive = blues, cyclical = ambers, defensive = greens. Three related families read as one palette; eleven unrelated
 * hues do not. The values are steps 8 to 10 of the Radix color scales.
 * Listed in legend order.
 */
export const SECTOR_COLORS: Record<string, string> = {
  // Sensitive
  'Information Technology': '#5eb1ef', // blue 8
  'Communication Services': '#9b9ef0', // iris 8
  Industrials: '#3e63dd', // indigo 9
  Energy: '#a8eeff', // sky 10 (dark scale)
  // Cyclical
  'Consumer Discretionary': '#ec9455', // orange 8
  Financials: '#e2a336', // amber 8
  Materials: '#ad7f58', // brown 9
  'Real Estate': '#cbb99f', // gold 11 (dark scale)
  // Defensive
  'Consumer Staples': '#65ba74', // grass 8
  'Health Care': '#53b9ab', // teal 8
  Utilities: '#8db654', // lime 8
}

const UNKNOWN_SECTOR_COLOR = '#8b8d98' // slate 9

/** For an asset that is faded out because it is not in the tangency portfolio. */
export const FADED_COLOR = '#3a3f47'

export const sectorOf = (info: AssetInfo, ticker: string): string | undefined => info[ticker]?.sector

/** The color of an asset on the charts: the color of its sector. */
export const assetColor = (info: AssetInfo, ticker: string): string => SECTOR_COLORS[sectorOf(info, ticker) ?? ''] ?? UNKNOWN_SECTOR_COLOR
