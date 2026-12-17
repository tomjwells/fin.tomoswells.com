'use client'

import * as React from 'react'
import { useAssetInfo } from '~/utils/AssetInfoContext'
import { assetLabel, type AssetInfo } from '~/utils/assetInfo'
import { InfoCircledIcon, MagnifyingGlassIcon, ShuffleIcon, Cross2Icon as X } from '@radix-ui/react-icons'
import { Command, CommandGroup, CommandItem } from '~/shadcn/Command'
import { Command as CommandPrimitive } from 'cmdk'
import { useRouter, useSearchParams } from 'next/navigation'
import { PageParams } from '../page'
import { Spinner, Badge, Flex, Button, TextField, Popover, IconButton, Text, Tooltip } from '@radix-ui/themes'
import { Trash2 } from 'lucide-react'

const DEBOUNCE_TIME = 150
/** Corner radius of a size 1 Radix button, for the two halves of the Randomize control. */
const RANDOMIZE_RADIUS = 'max(var(--radius-1), var(--radius-full))'
/** How long the pointer rests on a selected ticker before its company name appears. */
const CHIP_TOOLTIP_DELAY_MS = 120

export function getRandomElements(arr: string[], count: number): string[] {
  const result = new Set<string>()
  while (result.size < count && result.size < arr.length) {
    const randomIndex = Math.floor(Math.random() * arr.length)
    result.add(arr[randomIndex] || '')
  }
  return Array.from(result)
}

/** How well an asset matches a search. Higher is better; 0 means no match. All arguments are lower case. */
function matchScore(ticker: string, name: string, query: string): number {
  if (ticker === query) return 5
  if (ticker.startsWith(query)) return 4
  if (name.startsWith(query)) return 3
  if (name.split(/[^a-z0-9]+/).some((word) => word.startsWith(query))) return 2
  if (name.includes(query) || ticker.includes(query)) return 1
  return 0
}

/**
 * Orders assets for a search: exact ticker first, then tickers starting with the query, company names starting with it,
 * names with a word starting with it, and finally the query anywhere in the name or ticker. Assets that do not match are dropped.
 */
export function rankAssets(candidates: string[], query: string, info: AssetInfo): string[] {
  const q = query.trim().toLowerCase()
  if (q === '') return candidates

  const scored: { asset: string; score: number }[] = []
  for (const asset of candidates) {
    const score = matchScore(asset.toLowerCase(), (info[asset]?.longName ?? '').toLowerCase(), q)
    if (score > 0) scored.push({ asset, score })
  }
  return scored.sort((x, y) => y.score - x.score || x.asset.localeCompare(y.asset)).map((entry) => entry.asset)
}

export default function FancyMultiSelect({ assetsPromise, pageParams: pageParams }: { assetsPromise: Promise<string[]>; pageParams: PageParams }) {
  const assets = React.use(assetsPromise)
  const assetInfo = useAssetInfo()
  const selectedAssets = pageParams.assets
  const router = useRouter()
  const searchParams = useSearchParams()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [open, setOpen] = React.useState(false)
  const [selected, setSelected] = React.useState<PageParams['assets']>(selectedAssets)
  const [randomizeCount, setRandomizeCount] = React.useState<number>(100)
  const [inputValue, setInputValue] = React.useState('')
  const [isPending, startTransition] = React.useTransition()
  const [timer, setTimer] = React.useState<NodeJS.Timeout | null>(null)

  const update = () => {
    if (timer) clearTimeout(timer)

    setTimer(
      setTimeout(() => {
        startTransition(() => {
          const params = new URLSearchParams(searchParams)
          params.delete('assets')
          selected.forEach((asset) => {
            params.append('assets', asset)
          })
          router.push(`?${params}`, { scroll: false })
        })
      }, DEBOUNCE_TIME)
    )
  }

  React.useEffect(() => { void (!open && update()) }, [open, selected])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const input = inputRef.current
    if (input) {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (input.value === '') {
          setSelected((prev) => {
            const newSelected = [...prev]
            newSelected.pop()
            return newSelected
          })
          if (!open) {
            update()
          }
        }
      }
      // This is not a default behaviour of the <input /> field
      if (e.key === 'Escape') {
        input.blur()
      }
    }
  }

  const handleRandomizeCountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseInt(e.target.value)
    if (!isNaN(value)) {
      const clampedValue = Math.max(2, Math.min(500, value))
      setRandomizeCount(clampedValue)
    }
  }

  const suggestions = React.useMemo(
    () => rankAssets(assets.filter((asset) => !selected.includes(asset)), inputValue, assetInfo),
    [assets, selected, inputValue, assetInfo]
  )

  return (
    <Flex direction='column' gap='2'>
      {/* The three small controls, on their own row, right-aligned. */}
      <div className='flex flex-wrap items-center justify-end gap-2'>
        {/* One control: the number of assets to draw is a faded field on the left end of the Randomize button. */}
        <div className='inline-flex items-stretch'>
          <div
            className='flex items-center gap-1 pl-1.5 pr-1 focus-within:shadow-[inset_0_0_0_1px_var(--accent-a8)]'
            style={{ background: 'var(--accent-a4)', color: 'var(--accent-a11)', borderRadius: `${RANDOMIZE_RADIUS} 0 0 ${RANDOMIZE_RADIUS}` }}
          >
            <Tooltip content='Controls the number of assets output by the Randomize button. Min: 2, Max: 500.'>
              <InfoCircledIcon height='14' width='14' className='flex-none' />
            </Tooltip>
            {/* The browser's spin buttons are hidden: they do not fit in a field this small, and the arrow keys still work. */}
            <input
              type='number'
              aria-label='Number of assets'
              min='2'
              max='500'
              value={randomizeCount}
              onChange={handleRandomizeCountChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter') setSelected(getRandomElements(assets, randomizeCount))
              }}
              className='bg-transparent border-none outline-none tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none'
              style={{ width: '3.2ch', height: 'var(--space-5)', padding: 0, background: 'transparent', color: 'inherit', fontSize: 'var(--font-size-1)', lineHeight: 'var(--space-5)' }}
            />
          </div>
          <Button size='1' style={{ width: 120, borderRadius: `0 ${RANDOMIZE_RADIUS} ${RANDOMIZE_RADIUS} 0` }} onClick={() => setSelected(getRandomElements(assets, randomizeCount))}>
            <ShuffleIcon />
            Randomize
          </Button>
        </div>
        <Button size='1' style={{ width: 120 }} className="!text-red-400 dark:hover:!bg-red-500/20 !bg-neutral-200/10  !border-neutral-700" onClick={() => setSelected([])} variant='surface' color='gray'>
          <Trash2 size={12} /> Clear
        </Button>
      </div>
      {/* One box: the search field is its top row and the selected assets are listed under it. */}
      {/* Matching and ordering are done by rankAssets, so cmdk's own fuzzy filter is switched off. */}
      <Command onKeyDown={handleKeyDown} shouldFilter={false} className='relative h-auto overflow-visible bg-transparent'>
        <div className='border rounded-md text-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring'>
          <div className={`flex items-center gap-2 h-9 px-3 cursor-text ${selected.length > 0 ? 'border-b' : ''}`} onClick={() => inputRef.current?.focus()}>
            <MagnifyingGlassIcon className='h-4 w-4 flex-none text-muted-foreground' />
            <CommandPrimitive.Input
              ref={inputRef}
              value={inputValue}
              onValueChange={(e) => {
                setInputValue(e)
                update()
              }}
              onBlur={() => {
                setOpen(false)
                update()
              }}
              onFocus={() => setOpen(true)}
              placeholder='Select assets...'
              className='flex-1 min-w-0 bg-transparent border-none outline-none placeholder:text-muted-foreground'
              style={{ background: 'transparent' }}
            />
            {isPending && <Spinner />}
          </div>
          {selected.length > 0 && (
            <div className='flex gap-1 flex-wrap px-3 py-2'>
            {selected.map((asset) => {
              const chip = (
                <Badge variant='soft'>
                  {asset}
                  <button
                    className='ml-1 ring-offset-background rounded-full outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2'
                    onClick={() => setSelected((prev) => prev.filter((s) => s !== asset))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setSelected((prev) => prev.filter((s) => s !== asset))
                      }
                    }}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                    }}
                  >
                    <X className='h-3 w-3 text-muted-foreground hover:text-foreground' />
                  </button>
                </Badge>
              )
              const name = assetInfo[asset]?.longName
              // Hovering a ticker shows the company name; after the first one, moving to another shows its name at once.
              return name ? (
                <Tooltip key={asset} content={name} delayDuration={CHIP_TOOLTIP_DELAY_MS} disableHoverableContent>
                  {chip}
                </Tooltip>
              ) : (
                <React.Fragment key={asset}>{chip}</React.Fragment>
              )
            })}
            </div>
          )}
        </div>
        {/* Opens under the search row, over the selected assets. */}
        {open && suggestions.length > 0 ? (
          <div className='absolute left-0 right-0 z-50 rounded-md border bg-popover text-popover-foreground shadow-md outline-none animate-in' style={{ top: 40 }}>
            <CommandGroup className='h-full max-h-96 overflow-auto'>
              {suggestions.map((asset) => (
                <CommandItem
                  key={asset}
                  value={asset}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                  }}
                  onSelect={() => {
                    setInputValue('')
                    setSelected((prev) => [...prev, asset])
                  }}
                  className={'cursor-pointer'}
                >
                  {assetLabel(assetInfo, asset)}
                </CommandItem>
              ))}
            </CommandGroup>
          </div>
        ) : null}
      </Command>
    </Flex>
  )
}
