import { after } from 'next/server'
import z from 'zod'

import { env } from '~/env'
import { logger } from '~/utils/logger'
import type { PageParams } from './params'

const tangencyPortfolioSchema = z.object({
  weights: z.array(z.number()),
  return_: z.number(),
  risk: z.number(),
})

export const MPTSchema = z.object({
  tickers: z.array(z.string()),
  efficient_frontier: z.array(
    z.object({
      weights: z.array(z.number()),
      return_: z.number(),
      risk: z.number(),
    })
  ),
  asset_datapoints: z.array(
    z.object({
      ticker: z.string(),
      return_: z.number(),
      risk: z.number(),
    })
  ),
  tangency_portfolio: tangencyPortfolioSchema,
  sortino_variance: z.number(),
})
export type MPTData = z.infer<typeof MPTSchema>
export type TangencyPortfolio = z.infer<typeof tangencyPortfolioSchema>

const EMPTY: MPTData = {
  tickers: [],
  efficient_frontier: [],
  asset_datapoints: [],
  tangency_portfolio: { weights: [], return_: 0, risk: 0 },
  sortino_variance: 0,
}

/** Fetches the efficient frontier, tangency portfolio and Sortino variance from the Python API. Server only. */
export async function fetchMPT(pageParams: PageParams): Promise<MPTData> {
  if (pageParams.assets.length < 2) return EMPTY

  const queryParams = new URLSearchParams()
  pageParams.assets.forEach((asset) => queryParams.append('assets', asset))
  queryParams.append('startYear', pageParams.startYear.toString())
  queryParams.append('endYear', pageParams.endYear.toString())
  queryParams.append('r', pageParams.r.toString())
  queryParams.append('allowShortSelling', pageParams.allowShortSelling.toString())

  const fetchURL = `${env.APP_URL}/api/markowitz/main?${queryParams}`
  const response = await fetch(fetchURL, { next: { revalidate: env.NODE_ENV === 'production' ? 5 * 60 : 0 } })
  try {
    const parsed = MPTSchema.parse(await response.json())
    after(async () => { await logger.success(`${fetchURL} Request succeeded`) })
    return parsed
  } catch (error) {
    console.error(JSON.stringify(error))
    after(async () => { await logger.error(`${fetchURL}`, error) })
    throw new Error('Failed to fetch MPT data')
  }
}
