'use client'

import { createContext, useContext, useOptimistic, useTransition } from 'react'
import { Skeleton } from '@radix-ui/themes'
import { useRouter, useSearchParams } from 'next/navigation'
import type { PageParams } from '../page'
import { latestPrice } from '../actions'

/** What the inputs show. `price` is only set while a newly chosen asset is loading. */
type Shown = { ticker: string; K: string; price?: number }

type OptionParams = {
  shown: Shown
  /** True from the moment another asset is chosen until the page for it has arrived. */
  isPending: boolean
  /** Switches to another asset and sets the strike to its latest price. */
  changeTicker: (ticker: string) => void
}

const OptionParamsContext = createContext<OptionParams | null>(null)

const LatestPricesContext = createContext<Record<string, number>>({})

/** The latest price of every asset, fetched in the layout so that it is sent to the browser once and not with every change of a parameter. */
export function LatestPricesProvider({ prices, children }: { prices: Record<string, number>; children: React.ReactNode }) {
  return <LatestPricesContext.Provider value={prices}>{children}</LatestPricesContext.Provider>
}

/**
 * Lets the asset selector change the strike field. Choosing an asset shows its name, latest price and new strike at once,
 * from the latest prices (see LatestPricesProvider), while the option prices are computed on the server.
 */
export function OptionParamsProvider({ pageParams, children }: { pageParams: PageParams; children: React.ReactNode }) {
  const latestPrices = useContext(LatestPricesContext)
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  // Falls back to the page's own parameters as soon as the navigation has finished.
  const [shown, setShown] = useOptimistic<Shown, Shown>({ ticker: pageParams.ticker, K: pageParams.K }, (_, next) => next)

  const changeTicker = (ticker: string) => {
    startTransition(async () => {
      // An asset without a price here is asked for on its own. If that fails too, the strike is left out and the page fills it in.
      const price = latestPrices[ticker] ?? (await latestPrice(ticker).catch(() => undefined))
      const params = new URLSearchParams(searchParams)
      params.set('ticker', ticker)
      if (price === undefined) {
        params.delete('K')
      } else {
        const K = price.toFixed(0)
        params.set('K', K)
        setShown({ ticker, K, price })
      }
      router.push(`?${params}`, { scroll: false })
    })
  }

  return <OptionParamsContext.Provider value={{ shown, isPending, changeTicker }}>{children}</OptionParamsContext.Provider>
}

export function useOptionParams(): OptionParams {
  const value = useContext(OptionParamsContext)
  if (!value) throw new Error('useOptionParams must be used inside OptionParamsProvider')
  return value
}

/**
 * An option price. From the moment another asset is chosen it shows the loading placeholder, because the price on the page
 * belongs to the previous asset; the page for the new asset then arrives with its own placeholder until the price is computed.
 */
export function OptionPriceSlot({ children }: { children: React.ReactNode }) {
  const { isPending } = useOptionParams()
  return isPending ? <Skeleton>Loading</Skeleton> : children
}
