import NextLink from 'next/link'
import { Flex, Text, Link } from '@radix-ui/themes'
import { PageParams } from '../page'
import { env } from '~/env'

import { fetchMPT } from '../_lib/mpt'
import { MetricDefinitions } from './Methodology'
import ResultsView from './ResultsView'
import { Tex } from './Tex'

export type { MPTData } from '../_lib/mpt'

/** Fetches the results on the server. ResultsView draws them and keeps them up to date when the risk-free rate changes. */
export default async function ResultsSection({ pageParams }: { pageParams: PageParams }) {
  try {
    const data = await fetchMPT(pageParams)

    // Everything that contains KaTeX is rendered here, on the server, so that KaTeX stays out of the client bundle.
    // The symbols are the ones used in the Methodology section.
    const axisLabels = {
      x: <>Expected Volatility <Tex tex={String.raw`(\sigma_p)`} /></>,
      y: <>Expected Return <Tex tex='(R_p)' /></>,
    }
    return <ResultsView data={data} pageParams={pageParams} definitions={<MetricDefinitions />} axisLabels={axisLabels} />
  } catch (error) {
    console.error(JSON.stringify(error))
    return (
      <Flex direction='column' justify='center'>
        <Text color='red'>
          Something went wrong on the server. Large number of equities may cause the server to timeout before the request can be completed. Please either{' '}
          <Link asChild>
            <NextLink href={`?` + new URLSearchParams(pageParams as unknown as string).toString()}>try again</NextLink>
          </Link>
          , or reduce the number of equities.
        </Text>
        {env.NODE_ENV === 'development' && <Text>Error: {JSON.stringify(error)}</Text>}
      </Flex>
    )
  }
}
