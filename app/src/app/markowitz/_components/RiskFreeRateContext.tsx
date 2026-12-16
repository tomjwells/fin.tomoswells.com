'use client'

import { createContext, useContext, useEffect, useState } from 'react'

type RiskFreeRateState = { rate: number; setRate: (rate: number) => void }

const RiskFreeRateContext = createContext<RiskFreeRateState | null>(null)

/**
 * Holds the risk-free rate in the browser, so the slider and the results can react to a change at once
 * instead of waiting for the page to be rendered again on the server.
 */
export function RiskFreeRateProvider({ initialRate, children }: { initialRate: number; children: React.ReactNode }) {
  const [rate, setRate] = useState(initialRate)

  // The browser state is the source of truth: the other controls put this rate into the URLs they navigate to.
  // Only back/forward can bring a different rate from outside, so that is the one case where the URL is followed.
  // (Following the server-rendered rate on every navigation would undo a change made while a navigation was in flight.)
  useEffect(() => {
    const followUrl = () => {
      const fromUrl = Number(new URLSearchParams(window.location.search).get('r'))
      if (Number.isFinite(fromUrl) && fromUrl >= 0) setRate(fromUrl)
    }
    window.addEventListener('popstate', followUrl)
    return () => window.removeEventListener('popstate', followUrl)
  }, [])

  return <RiskFreeRateContext.Provider value={{ rate, setRate }}>{children}</RiskFreeRateContext.Provider>
}

export function useRiskFreeRate(): RiskFreeRateState {
  const state = useContext(RiskFreeRateContext)
  if (!state) throw new Error('useRiskFreeRate must be used inside <RiskFreeRateProvider>')
  return state
}
