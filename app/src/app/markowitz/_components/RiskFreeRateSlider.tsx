'use client'
import React from 'react'
import { Flex, Slider, TextField } from '@radix-ui/themes'
import { useRouter, useSearchParams } from 'next/navigation'

import { useRiskFreeRate } from './RiskFreeRateContext'

const SLIDER_MIN = 0
const SLIDER_MAX = 10
const DEBOUNCE_TIME = 300

/** `label` is rendered on the server (KaTeX) and passed in, so KaTeX is not shipped in the client bundle. */
export default function RiskFreeRateSlider({ label }: { label: React.ReactNode }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [, startTransition] = React.useTransition()
  const { rate, setRate } = useRiskFreeRate()
  const value = 100 * rate // in percent

  // The results follow `rate` at once in the browser (see ResultsView), so this only has to be quick to type into.
  const handleInputChange = (percent: number) => {
    if (percent >= 0) setRate(Number((percent / 100).toFixed(6)))
  }

  // Once the rate settles, put it in the URL. The page is then rendered again on the server in the background,
  // which brings the backend's exact tangency portfolio and the Sortino ratio for the new rate.
  React.useEffect(() => {
    if (Number(searchParams.get('r')) === rate) return

    const timer = setTimeout(() => {
      startTransition(() => {
        const params = new URLSearchParams(searchParams)
        params.set('r', rate.toFixed(6))
        router.replace(`?${params}`, { scroll: false })
      })
    }, DEBOUNCE_TIME)
    return () => clearTimeout(timer)
  }, [rate, searchParams, router])

  return (
    <Flex direction='row' align='center' gap='4' my='4'>
      <TextField.Root size='2' value={value.toFixed(2)} className='w-32' onChange={(e) => handleInputChange(parseFloat(e.target.value))} type='number'>
        <TextField.Slot>
          {/* The slot centers the KaTeX box, which leaves the symbol's baseline 1 px below the number's; this lifts it back onto it. */}
          <span style={{ position: 'relative', top: -1 }}>{label}</span>
        </TextField.Slot>
        <TextField.Slot>%</TextField.Slot>
      </TextField.Root>
      <Slider
        variant='classic'
        value={[(value * 100) / (SLIDER_MAX - SLIDER_MIN)]}
        style={{ width: 300 }}
        draggable
        onValueChange={(v) => {
          const position = v[0]
          if (position !== undefined) handleInputChange((position * (SLIDER_MAX - SLIDER_MIN)) / 100)
        }}
      />
    </Flex>
  )
}
