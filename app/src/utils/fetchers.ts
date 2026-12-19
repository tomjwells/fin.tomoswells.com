import z from 'zod'

import { env } from '~/env'
import { assetInfoSchema, type AssetInfo } from './assetInfo'

const CACHE_DURATION = 5 * 60

const getJSON = async <T>(url: string): Promise<T> => {
  const res = await fetch(url, {
    next: { revalidate: env.NODE_ENV === 'production' ? CACHE_DURATION : 0 },
  })
  if (!res.ok) throw new Error(`[fetchers] ${url} → ${res.status}`)
  return res.json() as Promise<T>
}

/**
 * The current 3-month U.S. Treasury bill rate, as a fraction: the latest close of ^IRX,
 * which the API's data refresh (api/refresh_data.py) stores with the price data.
 */
export const fetchRiskFreeRate = () =>
  // Rounded because the stored value carries single-precision noise (0.042720003128051756), which would end up in the page's URL.
  getJSON<{ rate: number }>(`${env.APP_URL}/api/risk_free_rate`).then((d) => Number((d.rate ?? 0.05).toFixed(6)))

/** The part of the API's /api/data_status answer that the frontend uses. */
const dataStatusSchema = z.object({ last_price_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })

/**
 * The last year the API has price data for, so that the date controls do not offer years with no data.
 * Falls back to the current year (no limit) if the API does not answer.
 */
export const fetchLastDataYear = async (): Promise<number> => {
  try {
    const { last_price_date } = dataStatusSchema.parse(await getJSON<unknown>(`${env.APP_URL}/api/data_status`))
    return Number(last_price_date.slice(0, 4))
  } catch (error) {
    console.warn('[fetchers] Could not read the data status; not limiting the date controls', error)
    return new Date().getFullYear()
  }
}

/**
 * Company name and sector per ticker. If the API does not answer, an empty answer: the pages then show bare tickers.
 */
export const fetchAssetInfo = async (): Promise<AssetInfo> => {
  try {
    return assetInfoSchema.parse(await getJSON<unknown>(`${env.APP_URL}/api/asset_info`))
  } catch (error) {
    console.error('[fetchers] Could not read the asset details; showing tickers without company names', error)
    return {}
  }
}

export const fetchAssets = () =>
  getJSON<string[]>(`${env.APP_URL}/api/assets`)

const latestPricesSchema = z.record(z.string(), z.number())

/**
 * The most recent price of every asset. If the API does not answer, an empty answer: the options page then
 * asks for the price of one asset at a time (see derivatives/actions.ts).
 */
export const fetchLatestPrices = async (): Promise<Record<string, number>> => {
  try {
    return latestPricesSchema.parse(await getJSON<unknown>(`${env.APP_URL}/api/latest_prices`))
  } catch (error) {
    console.warn('[fetchers] Could not read the latest prices; they will be fetched per asset', error)
    return {}
  }
}

export const fetchUnderlyingPrice = (ticker: string) => {
  if (!/^[A-Za-z0-9_]+$/.test(ticker)) throw new Error('Invalid ticker')
  return getJSON<{ price: number }>(`${env.APP_URL}/api/underlying_price/${ticker}`).then((d) => d.price)
}