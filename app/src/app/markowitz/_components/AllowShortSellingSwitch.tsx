'use client'
import { Switch } from '@radix-ui/themes'
import { PageParams } from '../page'
import { useRouter } from 'next/navigation'
import { useRiskFreeRate } from './RiskFreeRateContext'

export default function AllowShortSelling(pageParams: PageParams) {
  const router = useRouter()
  // The rate can have changed in the browser since this page was rendered on the server, so take the current one.
  const { rate } = useRiskFreeRate()
  return (
    <Switch
      mt={'4'}
      variant='surface'
      defaultChecked={pageParams.allowShortSelling}
      onCheckedChange={(checked) => {
        const queryParams = new URLSearchParams()
        pageParams.assets.forEach((asset) => queryParams.append('assets', asset))
        queryParams.append('startYear', `${pageParams.startYear}`)
        queryParams.append('endYear', `${pageParams.endYear}`)
        queryParams.append('r', `${rate}`)
        queryParams.append('allowShortSelling', `${checked}`)
        router.push(`?${queryParams}`, { scroll: false })
      }}
    />
  )
}
