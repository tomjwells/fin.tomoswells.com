import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { Card, Flex, Heading, Link, Text, Spinner } from '@radix-ui/themes'

import FancyMultiSelect           from './_components/FancyMultiSelect'
import RiskFreeRateSlider         from './_components/RiskFreeRateSlider'
import DateRangeSlider            from './_components/DateRangeSlider'
import AllowShortSelling          from './_components/AllowShortSellingSwitch'
import ResultsSection             from './_components/ResultsSection'
import Methodology                from './_components/Methodology'
import { Tex }                    from './_components/Tex'
import { RiskFreeRateProvider }   from './_components/RiskFreeRateContext'
import { pageParamsSchema }       from './_lib/params'

import { fetchAssets, fetchLastDataYear, fetchRiskFreeRate } from '~/utils/fetchers'

export const dynamic = 'force-dynamic'
// export const runtime = 'edge' 

const DEFAULT_INIT_RANDOM_NUMBER_OF_ASSETS = 100



export type { PageParams } from './_lib/params'


export default async function MPTPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const resolvedSearchParams = await searchParams
  const { data: pageParams, success } = pageParamsSchema.safeParse(resolvedSearchParams)

  if (!success) {
    console.log({searchParams: resolvedSearchParams, pageParams, success}) // Log to server
    const params = new URLSearchParams()
    const [assets, riskFreeRate, lastDataYear] = await Promise.all([fetchAssets(), fetchRiskFreeRate(), fetchLastDataYear()])
    console.log("assets and riskFreeRate returned successfully")
    getRandomElements(assets, DEFAULT_INIT_RANDOM_NUMBER_OF_ASSETS).forEach((asset) => params.append('assets', asset))
    params.append('r', `${riskFreeRate}`)
    params.append('startYear', `${lastDataYear - 10}`)
    params.append('endYear', `${lastDataYear}`)
    params.append('allowShortSelling', `${false}`)
    redirect(`?${params.toString()}`)
  }

  return (
    <Card className='w-full before:![background-color:transparent] !p-5'>
      <RiskFreeRateProvider initialRate={pageParams.r}>
      <Flex direction='column' gap='2' mb='4'>
        <Heading size='6'>Modern Portfolio Theory</Heading>
      </Flex>

      <Methodology />

      <Flex direction='column' gap='2' my='4'>
        <Heading size='3'>Choose a collection of assets to consider for a candidate portfolio.</Heading>
        <Text size='1' color='gray'>
          Hint: Start typing to find a particular ticker. The list of selectable tickers comes from the stocks in the S&P 500.
        </Text>
        <Suspense>
          <FancyMultiSelect assetsPromise={fetchAssets()} pageParams={pageParams} />
        </Suspense>

        <div className='flex flex-col my-4'>
          <Heading size='3'>Allow Short Selling</Heading>
          <Text size='2'>Select whether to allow short positions within the portfolio.</Text>
          <Suspense>
            <AllowShortSelling {...pageParams} />
          </Suspense>
        </div>

        <Flex direction='column' gap='2' className='my-4'>
          <div>
            <Heading size='3'>Risk-free rate</Heading>
            <Suspense>
              <Text size='2'>
                The current yield of the{' '}
                <Link href='https://finance.yahoo.com/quote/%5EIRX/' target='_blank' rel='noopener noreferrer'>
                  3-month U.S. Treasury bill
                </Link>{' '}
                is {(100 * (await fetchRiskFreeRate())).toFixed(2)}%.
              </Text>
            </Suspense>
          </div>
          <Suspense>
            <RiskFreeRateSlider label={<Tex tex='r_f' />} />
          </Suspense>
        </Flex>

        <Flex direction='column' gap='2' className='my-4'>
          <div>
            <Heading size='3'>Date Range</Heading>
            <Text size='2'>Asset returns and covariances are based on price action during a date range. Use the slider to adjust the date range used for the calculation.</Text>
          </div>
          <Suspense>
            <DateRangeSlider pageParams={pageParams} maxYear={await fetchLastDataYear()} />
          </Suspense>
        </Flex>

        <Heading size='5' mt='4'>Results</Heading>
        <Suspense fallback={<Flex justify='center' align='center' height='400px'><Spinner size='3' /></Flex>}>
          <ResultsSection pageParams={pageParams} />
        </Suspense>
      </Flex>
      </RiskFreeRateProvider>
    </Card>
  )
}

function getRandomElements(arr: string[], count: number): string[] {
  const result = new Set<string>()
  while (result.size < count && result.size < arr.length) {
    const randomIndex = Math.floor(Math.random() * arr.length)
    result.add(arr[randomIndex] || '')
  }
  return Array.from(result)
}
