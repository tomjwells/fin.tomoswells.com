/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
'use client'
import React from 'react'
import { useAssetInfo } from '~/utils/AssetInfoContext'
import type { MPTData } from '../page'
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, ScatterController } from 'chart.js'
import { Line } from 'react-chartjs-2'
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, ScatterController)
import { assetColor, FADED_COLOR } from '../_lib/colors'
import { isZeroWeight } from '../_lib/weights'

const tangentPortfolioColour = '#FFF'

/** The most assets listed in the hover tooltip of a frontier point; an ellipsis stands for the rest. */
const TOOLTIP_MAX_ROWS = 25

/** Up to this many assets on the chart, every one is labelled with its ticker. */
const MAX_ASSETS_ALL_LABELLED = 50

/**
 * The legend sits inside the plot, in the bottom right corner. Sizes in px. The widths are those of the widest legend
 * (all eleven sectors) in two columns and in one, so the space it is given does not depend on which sectors are listed.
 */
export const LEGEND_ROW_HEIGHT = 17
const LEGEND_WIDTH = { 2: 330, 1: 180 }
const LEGEND_INSET = 12
/** On a chart narrower than this (phones), the legend would cover most of the plot, so it goes below the chart instead. */
const LEGEND_INSIDE_MIN_CHART_WIDTH = 600

/** The axis ranges when the legend needs no extra room, and the plot size (px) assumed until Chart.js reports the real one. */
const DEFAULT_X_MAX = 0.7
const ASSUMED_PLOT_SIZE = { width: 680, height: 500 }

/**
 * Where the legend fits: how far the axes have to be extended so that no asset (or its ticker label) is drawn under it, and
 * whether it has two columns or one. Of everything that fits, the choice is the one that shrinks the rest of the chart least.
 * Depends only on the assets, the number of legend entries and the plot's size in px, so it does not move when the
 * risk-free rate or the "Fade" button changes.
 */
function fitLegend(assets, entries, yMinBase, yMax, plotSize) {
  let best = { xMax: DEFAULT_X_MAX, yMin: yMinBase, columns: 2, cost: Infinity }
  if (entries === 0) return best
  for (const columns of [2, 1]) {
    const rows = Math.ceil(entries / columns)
    // The legend's size with 10 px of air to its left and, above it, 30 px for a point with its label.
    const widthShare = (LEGEND_WIDTH[columns] + LEGEND_INSET + 10) / plotSize.width
    const heightShare = (rows * LEGEND_ROW_HEIGHT + LEGEND_INSET + 30) / plotSize.height
    if (widthShare > 0.8 || heightShare > 0.8) continue
    for (let extraX = 0; extraX <= 10; extraX++) {
      for (let extraY = 0; extraY <= 10; extraY++) {
        const xMax = Math.round((DEFAULT_X_MAX + 0.1 * extraX) * 10) / 10
        const yMin = extraY === 0 ? yMinBase : Math.floor((yMinBase - 0.1 * extraY) * 10 + 1e-9) / 10
        const legendLeft = xMax - widthShare * xMax // as a volatility
        const legendTop = yMin + heightShare * (yMax - yMin) // as a return
        if (assets.some((d) => d.risk >= legendLeft && d.return_ <= legendTop)) continue
        // How much the two axis ranges grew, which is how much everything else on the chart shrinks. Two columns win a tie.
        const cost = (xMax / DEFAULT_X_MAX) * ((yMax - yMin) / (yMax - yMinBase)) + (columns === 1 ? 0.001 : 0)
        if (cost < best.cost) best = { xMax, yMin, columns, cost }
      }
    }
  }
  return best
}

/** Space kept free at the left and bottom of the canvas for the axis titles, in px. */
const AXIS_TITLE_SPACE = 30
const axisTitleStyle = { position: 'absolute', whiteSpace: 'nowrap', pointerEvents: 'none', fontSize: 16, lineHeight: 1, color: 'rgba(255, 255, 255, 0.9)' }

export default function ChartJSChart({
  mptData,
  riskFreeRate,
  tangencyPortfolio,
  allowShortSelling,
  axisLabels,
  fadeUnheld,
  renderLegend,
  legendEntries,
}: {
  mptData: MPTData
  riskFreeRate: number
  tangencyPortfolio: MPTData['tangency_portfolio']
  allowShortSelling: boolean
  /** Axis titles, rendered on the server with KaTeX. Chart.js draws on a canvas and cannot show them, so they are laid over it as HTML. */
  axisLabels: { x: React.ReactNode; y: React.ReactNode }
  /** Draw the assets that are not in the tangency portfolio small and gray. */
  fadeUnheld: boolean
  /**
   * Draws the legend with `legendEntries` entries. With 1 or 2 columns it is shown in the bottom right corner of the plot;
   * with 'auto' (as many entries per row as fit) it is shown below the chart, which is what happens on narrow screens.
   */
  renderLegend: (columns: 1 | 2 | 'auto') => React.ReactNode
  legendEntries: number
}) {
  // Where Chart.js put the plot (the area inside the axes), so the HTML axis titles can be centred on it.
  // `width` and `height` are those of the whole canvas.
  type PlotArea = { left: number; right: number; top: number; bottom: number; width: number; height: number }
  const [plotArea, setPlotArea] = React.useState<PlotArea | null>(null)
  const assetInfo = useAssetInfo()
  const plotAreaRef = React.useRef<PlotArea | null>(null)

  // The tooltip element is outside this component's DOM (see getOrCreateTooltip), so it is removed by hand when the chart goes away.
  React.useEffect(() => () => document.querySelector('[data-chart-tooltip]')?.remove(), [])
  const data = mptData.efficient_frontier
  const slope = (tangencyPortfolio.return_ - riskFreeRate) / (tangencyPortfolio.risk - 0)
  console.log({tangencyPortfolio} )

  const X_MIN = 0
  const returns = mptData.asset_datapoints.map((d) => d.return_)
  console.log({returns})
  const Y_MAX = 0.2 + Math.max(...returns) // Best not to include tangencyPortfolio.return_ here since it can take on large values for certain portfolios

  // Decided from the width of the whole chart, which does not depend on the axes, so the choice cannot feed back into itself.
  const legendBelow = plotArea !== null && plotArea.width < LEGEND_INSIDE_MIN_CHART_WIDTH
  // Room for the legend in the bottom right corner: the axes are extended (to the right, downwards, or both) until no asset is under it.
  // A legend below the chart needs no room in the plot.
  const plotSize = plotArea ? { width: plotArea.right - plotArea.left, height: plotArea.bottom - plotArea.top } : ASSUMED_PLOT_SIZE
  const legendFit = React.useMemo(
    () => fitLegend(mptData.asset_datapoints, legendBelow ? 0 : legendEntries, Math.min(-0.2, ...mptData.asset_datapoints.map((d) => d.return_)), Y_MAX, plotSize),
    [mptData.asset_datapoints, legendBelow, legendEntries, Y_MAX, plotSize.width, plotSize.height]
  )
  const X_MAX = legendFit.xMax
  const Y_MIN = legendFit.yMin
  // const Y_MAX = 0.7
  console.log({ X_MAX, X_MIN, Y_MAX, Y_MIN, x: tangencyPortfolio.risk, y: tangencyPortfolio.return_ })

  const externalTooltipHandler = (context) => {
    // Tooltip Element
    const { chart, tooltip } = context
    const tooltipEl = getOrCreateTooltip(chart)

    // Hide if no tooltip
    if (tooltip.opacity === 0) {
      tooltipEl.style.opacity = 0
      return
    }

    // Set Text
    if (tooltip.body) {
      const titleLines = tooltip.title || []
      const bodyLines = tooltip.body.map((b) => b.lines)

      const tableHead = document.createElement('thead')

      // @ts-expect-error any
      titleLines.forEach((title) => {
        const tr = document.createElement('tr')
        tr.style.borderWidth = '0'

        const th = document.createElement('th')
        th.style.borderWidth = '0'

        // Square
        const span = document.createElement('span')
        const colors = tooltip.labelColors[0]
        span.style.background = colors.backgroundColor
        span.style.borderColor = colors.borderColor
        span.style.borderWidth = '2px'
        span.style.marginRight = '10px'
        span.style.height = '10px'
        span.style.width = '10px'
        span.style.display = 'inline-block'
        th.appendChild(span)

        if (tooltip.dataPoints[0]?.raw.weights) {
          th.appendChild(document.createTextNode('Efficient Frontier'))
        } else {
          if (tooltip.dataPoints[0]?.raw.status) {
            // + ` (${tooltip.dataPoints[0]?.raw.status})`
            th.appendChild(document.createTextNode(assetInfo[tooltip.dataPoints[0]?.raw.status]?.longName ?? tooltip.dataPoints[0]?.raw.status))
          } else if (tooltip.dataPoints[0]?.raw.title) {
            th.appendChild(document.createTextNode(tooltip.dataPoints[0]?.raw.title))
          } else {
            th.appendChild(document.createTextNode(title))
          }
        }

        tr.appendChild(th)
        tableHead.appendChild(tr)
      })

      const tableBody = document.createElement('tbody')
      // @ts-expect-error any
      bodyLines.forEach((body, i) => {
        const tr2 = document.createElement('tr')
        const td2 = document.createElement('td')
        const text2 = document.createTextNode(`Expected Return: ${(tooltip.dataPoints[0]?.raw.y * 100).toFixed(2)}%`)
        td2.appendChild(text2)
        tr2.appendChild(td2)

        const tr = document.createElement('tr')
        tr.style.backgroundColor = 'inherit'
        tr.style.borderWidth = '0'
        const td = document.createElement('td')
        td.style.borderWidth = '0'
        const text1 = document.createTextNode(`Volatility: ${(tooltip.dataPoints[0]?.raw.x * 100).toFixed(2)}%`)
        td.appendChild(text1)
        tr.appendChild(td)

        const tr3 = document.createElement('tr')
        const td3 = document.createElement('td')
        const text3 = document.createTextNode(`Sharpe Ratio: ${((tooltip.dataPoints[0]?.raw.y - riskFreeRate) / tooltip.dataPoints[0]?.raw.x).toFixed(2)}`)
        td3.appendChild(text3)
        tr3.appendChild(td3)

        tableBody.appendChild(tr2)
        tableBody.appendChild(tr)
        tableBody.appendChild(tr3)
      })

      // Remove old children
      const tableRoot = tooltipEl.querySelector('table')
      while (tableRoot.firstChild) {
        tableRoot.firstChild.remove()
      }

      // Add new children
      tableRoot.appendChild(tableHead)
      tableRoot.appendChild(tableBody)
    }

    // Remove old children
    const tableRoot = tooltipEl.querySelector('#tooltip-table')
    while (tableRoot.firstChild) {
      tableRoot.firstChild.remove()
    }
    // Add weights
    if (tooltip.dataPoints[0]?.raw.weights) {
      // console.log({ tooltipItems: tooltip.dataPoints[0]?.raw.weights })
      const weights: Record<string, number> = tooltip.dataPoints[0]!.raw.weights	

      if (weights) {
        // Create the table head
        const thead = document.createElement('thead')
        thead.style.width = '400px'
        const headerRow = document.createElement('tr')
        const tickerHeader = document.createElement('th')
        tickerHeader.textContent = 'Ticker'
        const weightHeader = document.createElement('th')
        weightHeader.textContent = 'Weight'
        headerRow.appendChild(tickerHeader)
        headerRow.appendChild(weightHeader)
        thead.appendChild(headerRow)
        const table = document.createElement('table')
        table.appendChild(thead)

        // Create the table body
        const tbody = document.createElement('tbody')
        const sortedEntries = Object.entries(weights).sort((a, b) => b[1] - a[1])
        // The list stops after TOOLTIP_MAX_ROWS assets, largest weight first, so that the tooltip does not run off the page.
        for (const [k, v] of sortedEntries.slice(0, TOOLTIP_MAX_ROWS)) {
          const row = document.createElement('tr')
          // Create a colored square
          const colorSquare = document.createElement('span')
          const color = assetColor(assetInfo, k)
          colorSquare.style.background = color
          colorSquare.style.borderColor = color
          colorSquare.style.borderWidth = '2px'
          colorSquare.style.marginRight = '10px'
          colorSquare.style.height = '10px'
          colorSquare.style.width = '10px'
          colorSquare.style.display = 'inline-block'

          const tickerDiv = document.createElement('div')
          tickerDiv.style.width = '100px'
          tickerDiv.style.whiteSpace = 'nowrap'

          // Add the color square and the text to the div
          tickerDiv.appendChild(colorSquare)
          tickerDiv.appendChild(document.createTextNode(k))

          // Add the div to the ticker cell
          const tickerCell = document.createElement('td')
          tickerCell.appendChild(tickerDiv)
          const weightCell = document.createElement('td')
          weightCell.textContent = `${(100 * v).toFixed(2)}%`
          row.appendChild(tickerCell)
          row.appendChild(weightCell)
          tbody.appendChild(row)
        }
        if (sortedEntries.length > TOOLTIP_MAX_ROWS) {
          // An ellipsis in place of the assets that were left out.
          const row = document.createElement('tr')
          const cell = document.createElement('td')
          cell.colSpan = 2
          cell.textContent = '…'
          cell.style.paddingLeft = '20px' // under the tickers, past the color squares
          row.appendChild(cell)
          tbody.appendChild(row)
        }
        table.appendChild(tbody)

        // Append
        const tooltipBody = tooltipEl.querySelector('#tooltip-table')
        tooltipBody.appendChild(table)
      }
    }

    // The canvas's position inside the element the tooltip is positioned against (see getOrCreateTooltip).
    const canvasRect = chart.canvas.getBoundingClientRect()
    const hostRect = tooltipHost(chart).getBoundingClientRect()
    const positionX = canvasRect.left - hostRect.left
    const positionY = canvasRect.top - hostRect.top

    // Display, position, and set styles for font
    tooltipEl.style.opacity = 1
    tooltipEl.style.left = positionX + tooltip.caretX + 'px'
    tooltipEl.style.top = positionY + tooltip.caretY + 'px'
    tooltipEl.style.font = tooltip.options.bodyFont.string
    tooltipEl.style.padding = tooltip.options.padding + 'px ' + tooltip.options.padding + 'px'
  }

  const minRiskDataPoint = data.reduce((min, current) => (current.risk < min.risk ? current : min), data[0])
  // The frontier does not depend on the risk-free rate, so its points are built once per result instead of on every rate change
  // (this component re-renders for each step of the rate slider).
  const frontierPoints = React.useMemo(
    () => data.map((d) => ({ x: d.risk, y: d.return_, weights: Object.fromEntries(d.weights.map((w, i) => [`${mptData.tickers[i]}`, w])) })),
    [data, mptData.tickers]
  )
  const tooManyLabels = mptData.asset_datapoints.length > MAX_ASSETS_ALL_LABELLED

  const chartData = {
    labels: data.map((d) => d.risk),
    datasets: [
      {
        label: 'Tangency Portfolio',
        data: [{ x: tangencyPortfolio.risk, y: tangencyPortfolio.return_, title: 'Tangency Portfolio' }], // replace with your actual data
        type: 'scatter', // set type to scatter
        mode: 'markers',
        borderColor: tangentPortfolioColour,
        backgroundColor: tangentPortfolioColour,
        pointBorderColor: tangentPortfolioColour,
        pointBackgroundColor: tangentPortfolioColour,
        pointBorderWidth: 1,
        pointHoverRadius: 10,
        pointHoverBackgroundColor: tangentPortfolioColour,
        pointHoverBorderColor: tangentPortfolioColour,
        pointHoverBorderWidth: 5,
        pointRadius: 5,
        pointHitRadius: 10,
        fill: false,
        showLine: false, // no line for this dataset
      },
      {
        label: 'Capital Market Line',
        data: [
          { x: 0, y: riskFreeRate, title: 'Risk-free Rate' },
          {
            x: slope * X_MAX + riskFreeRate > Y_MAX ? (Y_MAX - riskFreeRate) / slope : X_MAX,
            y: slope * X_MAX + riskFreeRate > Y_MAX ? Y_MAX : slope * X_MAX + riskFreeRate,
          },
        ],
        borderColor: tangentPortfolioColour,
        backgroundColor: 'transparent',
        fill: false,
        borderDash: [5, 5],
        borderWidth: 2,
      },

      {
        label: 'Efficient frontier',
        data: frontierPoints.filter((point) => point.y >= minRiskDataPoint.return_),
        borderColor: 'white',
        backgroundColor: 'transparent',
        pointBackgroundColor: 'white',
        pointBorderWidth: 0,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: 'white',
        pointHoverBorderColor: 'rewhite',
        pointHoverBorderWidth: 2,
        pointRadius: 0.1,
        pointHitRadius: 10,
        borderWidth: 1,
        fill: false,
      },
      {
        label: 'Inefficient frontier',
        hidden: !allowShortSelling,
        data: frontierPoints.filter((point) => point.y <= minRiskDataPoint.return_),
        borderColor: 'white',
        backgroundColor: 'transparent',
        pointBackgroundColor: 'white',
        pointBorderWidth: 0,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: 'white',
        pointHoverBorderColor: 'white',
        pointHoverBorderWidth: 2,
        pointRadius: 0.1,
        borderWidth: 1,
        pointHitRadius: 10,
        fill: false,
        borderDash: [5, 5],
      },

      ...mptData.asset_datapoints.map((d, i) => {
        // "Held" means in the tangency portfolio: a weight that the weights table would not show as 0.00%.
        const held = !isZeroWeight(tangencyPortfolio.weights[i] ?? 0)
        const faded = fadeUnheld && !held
        const color = faded ? FADED_COLOR : assetColor(assetInfo, d.ticker) // The color of the asset's sector
        // With many assets the ticker labels pile up, so only the held assets keep theirs.
        const hideLabel = tooManyLabels && !held

        return {
          label: d.ticker,
          data: [{ x: d.risk, y: d.return_, status: d.ticker, hideLabel }], // `status` also names the point in the tooltip
          type: 'scatter', // set type to scatter
          mode: 'markers',
          backgroundColor: 'blue', // customize as needed
          pointRadius: faded ? 4 : 6,
          order: faded ? 2 : 1, // Faded points are drawn underneath the others (lines and the tangency point have order 0, on top).
          fill: false,
          borderColor: color,
          pointBackgroundColor: color,
          pointBorderColor: color,
          pointHoverRadius: 10,
          pointHoverBackgroundColor: color,
        }
      }),
    ],
  }

  const scatterDataLabelsPlugin = {
    id: 'scatterDataLabels',
    afterDatasetsDraw(chart, args, options) {
      const { ctx } = chart
      ctx.save()

      ctx.font = '12px sans-serif'
      ctx.fillStyle = 'red'

      for (let x = 0; x < chart.config._config.data.datasets.length; x++) {
        const dataset = chart.config._config.data.datasets[x]
        if (dataset.data.length > 0) {
          const textWidth = ctx.measureText(dataset.data[0].status).width
          for (let i = 0; i < dataset.data.length; i++) {
            if (chart.config.data.datasets[x].data[i].status && !chart.config.data.datasets[x].data[i].hideLabel) {
              const meta = chart.getDatasetMeta(x)

              // Set the fillStyle to the color of the current datapoint
              ctx.fillStyle = dataset.pointBackgroundColor

              ctx.fillText(chart.config.data.datasets[x].data[i].status, meta.data[i].x - textWidth / 2, meta.data[i].y + 25)
            }
          }
        }
      }
      ctx.restore()
    },
  }

  // Reports the plot area to React after every layout (first draw, resize, new data).
  const plotAreaPlugin = {
    id: 'plotArea',
    afterLayout(chart) {
      const { left, right, top, bottom } = chart.chartArea
      const { width, height } = chart
      // Chart.js lays the chart out again on every update, which happens on every render of this component.
      // State is set only when the area really changed: setting it each time re-renders the component, which updates the chart, without end.
      const known = plotAreaRef.current
      if (known && known.left === left && known.right === right && known.top === top && known.bottom === bottom && known.width === width && known.height === height) return
      plotAreaRef.current = { left, right, top, bottom, width, height }
      setPlotArea(plotAreaRef.current)
    },
  }

  const options = {
    responsive: true,
    // Room for the HTML axis titles, which replace Chart.js's own (see axisLabels).
    layout: { padding: { left: AXIS_TITLE_SPACE, bottom: AXIS_TITLE_SPACE } },
    backgroundColor: 'transparent',
    height: 500,
    scales: {
      x: {
        // 'x' for x-axis
        type: 'linear',
        min: X_MIN, // set minimum value
        max: X_MAX, // set maximum value
        border: { dash: [4, 4] }, // for the grid lines
        grid: {
          color: 'rgba(256, 256, 256, 0.3)', // for the grid lines
          tickColor: 'rgba(256, 256, 256, 0.3)', // for the tick mark
          tickBorderDash: [4, 4], // also for the tick, if long enough
          tickLength: 0, // just to see the dotted line
          tickWidth: 1,
          drawTicks: true, // true is default
          drawOnChartArea: true, // true is default
        },
        ticks: {
          stepSize: 0.1, // set increment size
          color: 'rgba(256, 256, 256, 0.7)', // grey color
          borderDash: [5, 5], // dashed lines
          callback: (value: number, index: number, values: number[]) => Math.round(value * 10) * 10 + '%', // convert to percentage
          font: {
            size: 14,
          },
        },
      },
      y: {
        // 'y' for y-axis
        type: 'linear',
        min: Y_MIN, // set minimum value
        max: Y_MAX, // set maximum value
        ticks: {
          stepSize: 0.1, // set increment size
          color: 'rgba(256, 256, 256, 0.7)', // grey color
          borderDash: [5, 5], // dashed lines
          callback: function (value: number, index: number, values: number[]) {
            // Don't display the label for Y_MIN and Y_MAX
            if (value === Y_MIN || value === Y_MAX) return ''
            return Math.round(value * 10) * 10 + '%' // convert to percentage
          },
          font: {
            size: 14,
          },
        },
        border: { dash: [4, 4] }, // for the grid lines
        grid: {
          color: function (context: { tick: { value: number } }) {
            return context.tick.value === Y_MIN || context.tick.value === Y_MAX ? 'transparent' : 'rgba(128, 128, 128, 0.5)'
          },
          tickBorderDash: [4, 4], // also for the tick, if long enough
          tickLength: 10, // just to see the dotted line
          tickWidth: 1,
          drawTicks: true, // true is default
          drawOnChartArea: true, // true is default
        },
      },
    },
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        enabled: false,
        position: 'nearest',
        external: externalTooltipHandler,
      },
    },
    tooltips: {
      enabled: true,
      callbacks: {
        label: function (tooltipItem: { yLabel: string }) {
          return tooltipItem.yLabel + '%'
        },
      },
    },
    elements: {
      line: {
        tension: 0,
      },
    },
    maintainAspectRatio: false,
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      {/* The chart takes the height that the legend below it (if any) leaves, so the whole keeps its height. */}
      <div style={{ position: 'relative', flex: '1 1 0', minHeight: 0 }}>
        <Line data={chartData} options={options} plugins={[scatterDataLabelsPlugin, plotAreaPlugin]} />
        {plotArea && (
          <>
            <div style={{ ...axisTitleStyle, left: (plotArea.left + plotArea.right) / 2, bottom: AXIS_TITLE_SPACE / 2, transform: 'translate(-50%, 50%)' }}>{axisLabels.x}</div>
            <div style={{ ...axisTitleStyle, left: AXIS_TITLE_SPACE / 2, top: (plotArea.top + plotArea.bottom) / 2, transform: 'translate(-50%, -50%) rotate(-90deg)' }}>
              {axisLabels.y}
            </div>
            {!legendBelow && (
              <div style={{ position: 'absolute', pointerEvents: 'none', right: plotArea.width - plotArea.right + LEGEND_INSET, bottom: plotArea.height - plotArea.bottom + LEGEND_INSET }}>
                {renderLegend(legendFit.columns)}
              </div>
            )}
          </>
        )}
      </div>
      {legendBelow && <div style={{ paddingTop: LEGEND_INSET }}>{renderLegend('auto')}</div>}
    </div>
  )
}

/** The element the tooltip is placed in and positioned against. */
const tooltipHost = (chart) => chart.canvas.closest('.radix-themes') ?? document.body

const getOrCreateTooltip = (chart) => {
  // The tooltip lives in the theme's root element, not next to the canvas, so that it can extend beyond the chart's card
  // (the cards clip their contents) while keeping the theme's font.
  let tooltipEl = document.querySelector('[data-chart-tooltip]')

  if (!tooltipEl) {
    tooltipEl = document.createElement('div')
    tooltipEl.dataset.chartTooltip = ''
    tooltipEl.style.background = 'rgba(0, 0, 0, 0.7)'
    tooltipEl.style.borderRadius = '3px'
    tooltipEl.style.color = 'white'
    tooltipEl.style.opacity = 1
    tooltipEl.style.pointerEvents = 'none'
    tooltipEl.style.position = 'absolute'
    tooltipEl.style.zIndex = '1000'
    tooltipEl.style.transform = 'translate(-50%, 0)'
    tooltipEl.style.transition = 'all .1s ease'

    const table = document.createElement('table')
    const table2 = document.createElement('table')
    table2.id = 'tooltip-table'
    table.style.margin = '0px'

    tooltipEl.appendChild(table)
    tooltipEl.appendChild(table2)
    tooltipHost(chart).appendChild(tooltipEl)
  }

  return tooltipEl
}
