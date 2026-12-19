'use server'

import { fetchUnderlyingPrice } from '~/utils/fetchers'

/** The latest price of one asset, for when the page was not given it up front. */
export async function latestPrice(ticker: string): Promise<number> {
  return fetchUnderlyingPrice(ticker)
}
