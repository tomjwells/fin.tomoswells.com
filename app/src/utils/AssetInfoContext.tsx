'use client'

import { createContext, useContext } from 'react'
import type { AssetInfo } from './assetInfo'

const AssetInfoContext = createContext<AssetInfo>({})

/** Makes the company names and sectors, fetched on the server, available to the client components of a page. */
export function AssetInfoProvider({ info, children }: { info: AssetInfo; children: React.ReactNode }) {
  return <AssetInfoContext.Provider value={info}>{children}</AssetInfoContext.Provider>
}

export const useAssetInfo = (): AssetInfo => useContext(AssetInfoContext)
