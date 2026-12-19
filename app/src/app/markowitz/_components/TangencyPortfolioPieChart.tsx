'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Table } from '@radix-ui/themes'
import { ArrowDownIcon, ArrowUpIcon, CaretSortIcon } from '@radix-ui/react-icons'
import { Bar } from 'react-chartjs-2'
import { Chart, BarElement, BarController, CategoryScale, LinearScale } from 'chart.js'
import { assetColor } from '../_lib/colors'
import { isZeroWeight, roundTo } from '../_lib/weights'
import { useAssetInfo } from '~/utils/AssetInfoContext'
import { MPTData } from './ResultsSection'

Chart.register(BarController, BarElement, CategoryScale, LinearScale)

type SortKey = 'asset' | 'weight' | 'return' | 'risk' | 'sharpe'
type SortDirection = 'desc' | 'asc'
/** One level of the sort. Levels are applied in order: the first is the main sort, later ones break ties. */
type SortLevel = { key: SortKey; direction: SortDirection }
type Row = { ticker: string; asset: string; weight: number; return: number; risk: number; sharpe: number }

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'asset', label: 'Asset' },
  { key: 'weight', label: 'Portfolio Weight' },
  { key: 'return', label: 'Expected Return' },
  { key: 'risk', label: 'Volatility' },
  { key: 'sharpe', label: 'Sharpe Ratio' },
]

const DEFAULT_SORT: SortLevel[] = [{ key: 'weight', direction: 'desc' }]

/** Numbers start largest-first; names start A to Z. */
const firstDirection = (key: SortKey): SortDirection => (key === 'asset' ? 'asc' : 'desc')

/** The three modes of a column, in click order: first direction, the opposite direction, then not sorted (undefined). */
function nextDirection(key: SortKey, current: SortDirection | undefined): SortDirection | undefined {
  const first = firstDirection(key)
  if (current === undefined) return first
  if (current === first) return first === 'desc' ? 'asc' : 'desc'
  return undefined
}

/**
 * A plain click sorts by that column alone. A shift-click keeps the other levels and cycles this column in place
 * (or adds it as the last level), which is how several columns are sorted at once.
 */
function toggleSort(levels: SortLevel[], key: SortKey, keepOthers: boolean): SortLevel[] {
  const direction = nextDirection(key, levels.find((level) => level.key === key)?.direction)

  if (!keepOthers) return direction ? [{ key, direction }] : []
  if (!direction) return levels.filter((level) => level.key !== key)
  if (levels.some((level) => level.key === key)) return levels.map((level) => (level.key === key ? { key, direction } : level))
  return [...levels, { key, direction }]
}

/**
 * Rows are compared on the values as displayed (rounded with `roundTo` when the rows are built). The solver returns weights
 * such as 3e-9 that all show as 0.00%; sorted on the raw numbers they would never tie, so a second sort column would have no effect on them.
 */
function compareRows(a: Row, b: Row, levels: SortLevel[]): number {
  for (const { key, direction } of levels) {
    const difference = key === 'asset' ? a.asset.localeCompare(b.asset) : a[key] - b[key]
    if (difference !== 0) return direction === 'asc' ? difference : -difference
  }
  return 0
}

/**
 * `weights` and `riskFreeRate` come from ResultsView, which recomputes them in the browser when the rate changes.
 * The bar chart leaves out the assets with a zero weight unless `showAllAssets` is set; the table always lists every asset.
 */
function TangencyPortfolioPieChart({
  mptData,
  weights,
  riskFreeRate,
  showAllAssets,
}: {
  mptData: MPTData
  weights: number[]
  riskFreeRate: number
  showAllAssets: boolean
}) {
  const [sortLevels, setSortLevels] = useState<SortLevel[]>(DEFAULT_SORT)
  const assetInfo = useAssetInfo()

  // With no sort levels the rows keep the order the assets were selected in (Array.prototype.sort is stable).
  // Each value is rounded to the precision its column displays: 2 decimals of a percent for weights, 1 for return and risk, 2 for Sharpe.
  const rows = useMemo(() => {
    const unsorted: Row[] = mptData.asset_datapoints.map((datapoint, index) => ({
      ticker: datapoint.ticker,
      asset: assetInfo[datapoint.ticker]?.longName || datapoint.ticker,
      weight: roundTo(weights[index] ?? 0, 4),
      return: roundTo(datapoint.return_, 3),
      risk: roundTo(datapoint.risk, 3),
      sharpe: roundTo((datapoint.return_ - riskFreeRate) / datapoint.risk, 2),
    }))
    return unsorted.sort((a, b) => compareRows(a, b, sortLevels))
  }, [mptData, weights, riskFreeRate, sortLevels, assetInfo])

  // Prepare the data for the bar chart
  const bars = mptData.tickers
    .map((ticker, index) => ({ ticker, weight: weights[index] ?? 0 }))
    .filter((bar) => showAllAssets || !isZeroWeight(bar.weight))
  // Chart.js animates bar number i to the new bar number i. When the set of bars changes (the "Show all assets" button, or an asset
  // entering or leaving the portfolio) that would morph one asset's bar into another's, so that update is drawn without animation.
  const barsKey = bars.map((bar) => bar.ticker).join(',')
  const previousBarsKey = useRef(barsKey)
  const sameBars = previousBarsKey.current === barsKey
  useEffect(() => {
    previousBarsKey.current = barsKey
  }, [barsKey])

  const chartData = {
    labels: bars.map((bar) => bar.ticker),
    datasets: [
      {
        label: 'Weighting',
        data: bars.map((bar) => bar.weight),
        borderColor: bars.map((bar) => assetColor(assetInfo, bar.ticker)),
        backgroundColor: bars.map((bar) => assetColor(assetInfo, bar.ticker)),
        maxBarThickness: 48, // A handful of bars would otherwise each be as wide as a column of the page.
      },
    ],
  }

  // Prepare the options for the bar chart
  const options = {
    responsive: true,
    plugins: {
      legend: {
        display: false,
      },
      title: {
        display: true,
        text: `Weighting of each asset in the tangency portfolio${showAllAssets ? '' : ' (non-zero weights only)'}`,
      },
    },
    scales: {
      y: {
        ticks: {
          // Include a percent sign in the ticks
          callback: function (value: number) {
            return (100 * value).toFixed(0) + '%'
          },
        },
      },
    },
  }

  return (
    <>
      {/* @ts-expect-error chartjs */}
      <Bar data={chartData} options={options} updateMode={sameBars ? undefined : 'none'} />
      <Table.Root>
        <Table.Header>
          <Table.Row>
            {/* The column of color dots: no heading. */}
            <Table.ColumnHeaderCell width='1px' pr='0' />
            {COLUMNS.map(({ key, label }) => {
              const position = sortLevels.findIndex((level) => level.key === key)
              const direction = sortLevels[position]?.direction
              return (
                <Table.ColumnHeaderCell key={key} aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none'}>
                  <button
                    type='button'
                    className={`inline-flex items-center gap-1 text-left select-none cursor-pointer hover:text-white ${direction ? 'text-white' : ''}`}
                    onClick={(event) => setSortLevels((levels) => toggleSort(levels, key, event.shiftKey))}
                  >
                    {label}
                    {direction === 'desc' && <ArrowDownIcon />}
                    {direction === 'asc' && <ArrowUpIcon />}
                    {!direction && <CaretSortIcon className='opacity-40' />}
                    {/* The priority number is only shown when more than one column is sorted. */}
                    {direction && sortLevels.length > 1 && <span className='text-[10px] opacity-70'>{position + 1}</span>}
                  </button>
                </Table.ColumnHeaderCell>
              )
            })}
          </Table.Row>
        </Table.Header>

        <Table.Body>
          {rows.map((row) => (
            <Table.Row key={row.ticker}>
              <Table.Cell width='1px' pr='0' style={{ verticalAlign: 'middle' }}>
                <span style={{ display: 'block', width: 8, height: 8, borderRadius: '50%', background: assetColor(assetInfo, row.ticker) }} />
              </Table.Cell>
              <Table.RowHeaderCell>{row.asset}</Table.RowHeaderCell>
              <Table.Cell>{(100 * row.weight).toFixed(2)}%</Table.Cell>
              <Table.Cell>{(100 * row.return).toFixed(1)}%</Table.Cell>
              <Table.Cell>{(100 * row.risk).toFixed(1)}%</Table.Cell>
              <Table.Cell>{row.sharpe.toFixed(2)}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </>
  )
}

// Memoized so that ResultsView can update it at a lower priority than the chart and metrics (100 table rows are slow to render).
export default memo(TangencyPortfolioPieChart)
