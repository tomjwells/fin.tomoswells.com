'use client'

import { Spinner } from '@radix-ui/themes'
import { Box, Flex, Text, TextField } from '@radix-ui/themes'
import { useRouter, useSearchParams } from 'next/navigation'
import { useTransition, useState, use } from 'react'
import type { PageParams } from '../page'
import { useOptionParams } from './OptionParamsContext'

const DEBOUNCE_TIME = 250

export default function SetStrike({ pageParams, currentPricePromise }: { pageParams: PageParams; currentPricePromise: Promise<number> }) {
  const currentPrice = use(currentPricePromise)
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [timer, setTimer] = useState<NodeJS.Timeout | null>(null)
  // The asset and strike to show: those of a newly chosen asset while it loads, otherwise the page's.
  const { shown } = useOptionParams()

  return (
    <Flex direction='column' gap='2'>
      <label htmlFor='strike-price'>Strike Price</label>
      <Box maxWidth='200px'>
        {/* The field keeps its own text while it is edited, so it is recreated when the asset changes, to show that asset's strike. */}
        <TextField.Root
          key={shown.ticker}
          size='2'
          defaultValue={shown.K}
          type='number'
          onChange={(e) => {
            if (timer) {
              clearTimeout(timer)
            }
            
            const value = e.target?.value
            if (typeof value === 'string') {
              setTimer(
                setTimeout(() => {
                  startTransition(() => {
                    const params = new URLSearchParams(searchParams)
                    params.set('K', value)
                    router.push(`?${params}`, { scroll: false })
                  })
                }, DEBOUNCE_TIME)
              )
            }
            
          }}
        >
          <TextField.Slot>$</TextField.Slot>
          <TextField.Slot>{isPending && <Spinner />}</TextField.Slot>
        </TextField.Root>
      </Box>
      <Text color='gray' size='2'>
        (Current price: ${(shown.price ?? currentPrice).toFixed(2)})
      </Text>
    </Flex>
  )
}
