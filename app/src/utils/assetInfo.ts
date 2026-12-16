import z from 'zod'

/**
 * What the frontend uses of the API's /api/asset_info answer: per ticker, the company name and its GICS sector.
 * The API keeps these with the price data (api/refresh_data.py), so they follow the data refresh.
 */
export const assetInfoSchema = z.record(z.string(), z.object({ longName: z.string().optional(), sector: z.string().optional() }))

export type AssetInfo = z.infer<typeof assetInfoSchema>

/** How an asset is listed where there is room for its name: "Apple Inc. (AAPL)", or the bare ticker if the name is not known. */
export const assetLabel = (info: AssetInfo, ticker: string): string => {
  const name = info[ticker]?.longName
  return name ? `${name} (${ticker})` : ticker
}
