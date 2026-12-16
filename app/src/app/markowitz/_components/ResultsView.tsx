'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import { Box, Button, Card, Flex, Heading, Skeleton, Text } from '@radix-ui/themes'

import type { MPTData } from '../_lib/mpt'
import type { PageParams } from '../_lib/params'
import { panelBackground } from '../_lib/styles'
import { estimateTangency } from '../_lib/tangency'
import ChartJSChart, { LEGEND_ROW_HEIGHT } from './ChartJSChart'
import { useRiskFreeRate } from './RiskFreeRateContext'
import { FADED_COLOR, SECTOR_COLORS, sectorOf } from '../_lib/colors'
import { useAssetInfo } from '~/utils/AssetInfoContext'
import { isZeroWeight } from '../_lib/weights'
import TangencyPortfolioPieChart from './TangencyPortfolioPieChart'

const sameRate = (a: number, b: number) => Math.abs(a - b) < 1e-9

/**
 * The sectors with their colors, in one or two columns that are filled top to bottom (so the sectors of one color family stay together),
 * or, with 'auto' columns, in centered rows of as many sectors as fit.
 * A sector in `faded` is shown in gray: none of its assets is drawn in color at the moment.
 */
function SectorLegend({ sectors, faded, columns }: { sectors: string[]; faded: Set<string>; columns: 1 | 2 | 'auto' }) {
  const layout: React.CSSProperties =
    columns === 'auto'
      ? { display: 'flex', flexWrap: 'wrap', justifyContent: 'center' }
      : { display: 'grid', gridAutoFlow: 'column', gridTemplateRows: `repeat(${Math.ceil(sectors.length / columns)}, ${LEGEND_ROW_HEIGHT}px)` }
  return (
    <div style={{ ...layout, columnGap: 16 }}>
      {sectors.map((sector) => (
        <Flex key={sector} align='center' gap='2' style={{ height: LEGEND_ROW_HEIGHT }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: faded.has(sector) ? FADED_COLOR : SECTOR_COLORS[sector], flexShrink: 0 }} />
          <Text size='1' color='gray' style={{ whiteSpace: 'nowrap', lineHeight: 1, opacity: faded.has(sector) ? 0.45 : 1 }}>{sector}</Text>
        </Flex>
      ))}
    </div>
  )
}

/**
 * Draws the results. `data` holds the backend's answer for the rate the page was rendered with (`pageParams.r`).
 *
 * When the risk-free rate is changed, the browser's rate runs ahead of that. Until the page has been rendered again
 * (RiskFreeRateSlider triggers that in the background), the tangency portfolio is recomputed here from the efficient
 * frontier, which does not depend on the rate, so the chart, metrics and table follow the slider at once.
 * The Sortino ratio is the exception: it needs the portfolio's daily returns, which only the backend has, so it waits.
 */
export default function ResultsView({
  data,
  pageParams,
  definitions,
  axisLabels,
}: {
  data: MPTData
  pageParams: PageParams
  /** `definitions` and `axisLabels` contain KaTeX, so they are rendered on the server and passed in. */
  definitions: React.ReactNode
  axisLabels: { x: React.ReactNode; y: React.ReactNode }
}) {
  const { rate } = useRiskFreeRate()
  const assetInfo = useAssetInfo()
  const { allowShortSelling } = pageParams
  const hasPortfolio = data.tickers.length >= 2
  const isExact = sameRate(pageParams.r, rate)

  const tangency = useMemo(
    () => (isExact ? data.tangency_portfolio : (estimateTangency(data.efficient_frontier, rate, allowShortSelling) ?? data.tangency_portfolio)),
    [isExact, data, rate, allowShortSelling]
  )

  // The bar chart and table are the slow part to render, so they follow a moment behind and never hold up the slider.
  const tableWeights = useDeferredValue(tangency.weights)
  const tableRate = useDeferredValue(rate)
  // Whether the weights bar chart also shows the assets with a zero weight. Browser state only: not in the URL.
  const [showAllAssets, setShowAllAssets] = useState(false)
  // Whether the frontier chart fades the assets that are not in the tangency portfolio: on by default. Browser state only as well.
  // The button is never disabled: when every asset is held (short selling), there is simply nothing to fade.
  const [fadeUnheld, setFadeUnheld] = useState(true)

  // The legend lists the sectors of all the assets on the chart. Its size must not depend on the Fade button (the chart makes
  // room for it), so a sector whose assets are all faded stays in the list and is shown in gray.
  const legendSectors = useMemo(() => {
    const present = new Set(data.tickers.map((ticker) => sectorOf(assetInfo, ticker)))
    return Object.keys(SECTOR_COLORS).filter((sector) => present.has(sector))
  }, [data.tickers, assetInfo])
  const fadedSectors = useMemo(() => {
    if (!fadeUnheld) return new Set<string>()
    const held = new Set(data.tickers.filter((_, index) => !isZeroWeight(tangency.weights[index] ?? 0)).map((ticker) => sectorOf(assetInfo, ticker)))
    return new Set(legendSectors.filter((sector) => !held.has(sector)))
  }, [data.tickers, tangency.weights, fadeUnheld, legendSectors, assetInfo])

  return (
    <Flex direction='column' gap='6'>
      {!hasPortfolio && <Flex justify='center'>Enter two or more ticker symbols to see the efficient frontier.</Flex>}
      <Card className='!p-4' style={panelBackground}>
        {hasPortfolio && (
          <Flex justify='end' px='4' pt='2'>
            {/* A toggle: pressed (solid) = assets that are not in the tangency portfolio are drawn small and gray. */}
            <Button
              size='1'
              variant={fadeUnheld ? 'solid' : 'surface'}
              color={fadeUnheld ? undefined : 'gray'}
              aria-pressed={fadeUnheld}
              onClick={() => setFadeUnheld((faded) => !faded)}
            >
              Fade zero-weight assets
            </Button>
          </Flex>
        )}
        <Box height='600px' width='9' p='4'>
          <ChartJSChart
            mptData={data}
            riskFreeRate={rate}
            tangencyPortfolio={tangency}
            allowShortSelling={allowShortSelling}
            axisLabels={axisLabels}
            fadeUnheld={fadeUnheld}
            legendEntries={legendSectors.length}
            renderLegend={(columns) => <SectorLegend sectors={legendSectors} faded={fadedSectors} columns={columns} />}
          />
        </Box>
      </Card>
      <Text>The efficient frontier, or set of efficient portfolios is indicated by the solid white line. These portfolios are "efficient"/optimal in the sense that they achieve the minimized risk (volatility) for a given level of expected return.</Text>
      {hasPortfolio && (
        <>
          <Flex direction='column' gap='4'>
            <div>
              <Heading size='5'>Tangency Portfolio Metrics</Heading>
              {definitions}
            </div>
            <Flex gap='4'>
              <div className='w-1/2'>
                <Heading size='4' color='gray'>Expected Return</Heading>
                <Heading size='6'>{`${(100 * tangency.return_).toFixed(1)}%`}</Heading>
              </div>
              <div className='w-1/2'>
                <Heading size='4' color='gray'>Volatility</Heading>
                <Heading size='6'>{`${(100 * tangency.risk).toFixed(1)}%`}</Heading>
              </div>
            </Flex>
            <Flex gap='4'>
              <div className='w-1/2'>
                <Heading size='4' color='gray'>Sharpe Ratio</Heading>
                <Heading size='6'>{((tangency.return_ - rate) / tangency.risk).toFixed(2)}</Heading>
              </div>
              <div className='w-1/2'>
                <Heading size='4' color='gray'>Sortino Ratio</Heading>
                {/* Only the backend can compute this one, so it waits for the page to be rendered again. */}
                <Heading size='6'>
                  {/* `inert` is passed because Radix Themes 3.0.0 sets inert='' itself, which React 19 warns about. */}
                  <Skeleton loading={!isExact} inert>{((tangency.return_ - rate) / Math.sqrt(data.sortino_variance)).toFixed(2)}</Skeleton>
                </Heading>
              </div>
            </Flex>
          </Flex>
          <Flex justify='between' align='center' gap='4'>
            <Heading size='4'>Tangency Portfolio Weights</Heading>
            {/* A toggle: pressed (solid) = the bar chart also shows the assets with a zero weight. Disabled when there are none to add. */}
            <Button
              size='1'
              variant={showAllAssets ? 'solid' : 'surface'}
              color={showAllAssets ? undefined : 'gray'}
              aria-pressed={showAllAssets}
              disabled={!tableWeights.some(isZeroWeight)}
              onClick={() => setShowAllAssets((shown) => !shown)}
            >
              Show all assets
            </Button>
          </Flex>
          <TangencyPortfolioPieChart mptData={data} weights={tableWeights} riskFreeRate={tableRate} showAllAssets={showAllAssets} />
        </>
      )}
    </Flex>
  )
}
