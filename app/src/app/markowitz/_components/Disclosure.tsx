'use client'

import { createContext, useContext, useId, useState } from 'react'
import { Link } from '@radix-ui/themes'

type DisclosureState = { open: boolean; toggle: () => void; panelId: string }

const DisclosureContext = createContext<DisclosureState | null>(null)

function useDisclosure(): DisclosureState {
  const state = useContext(DisclosureContext)
  if (!state) throw new Error('DisclosureTrigger and DisclosurePanel must be rendered inside <Disclosure>')
  return state
}

/** Shares one open/closed state between a trigger and a panel that sit in different places in the markup. */
export function Disclosure({ children, defaultOpen = false }: { children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  const panelId = useId()

  return <DisclosureContext.Provider value={{ open, toggle: () => setOpen((o) => !o), panelId }}>{children}</DisclosureContext.Provider>
}

/** A link-styled button that opens and closes the panel. */
export function DisclosureTrigger({ children }: { children: React.ReactNode }) {
  const { open, toggle, panelId } = useDisclosure()

  return (
    <Link asChild>
      <button type='button' onClick={toggle} aria-expanded={open} aria-controls={panelId} className='cursor-pointer'>
        {children} <span aria-hidden>{open ? '▾' : '▸'}</span>
      </button>
    </Link>
  )
}

/** The collapsible content. It stays in the HTML when closed, so the math is server-rendered once. */
export function DisclosurePanel({ children }: { children: React.ReactNode }) {
  const { open, panelId } = useDisclosure()

  return (
    <div id={panelId} hidden={!open}>
      {children}
    </div>
  )
}
