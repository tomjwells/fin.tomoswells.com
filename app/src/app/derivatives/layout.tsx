import { AssetInfoProvider } from '~/utils/AssetInfoContext'
import { fetchAssetInfo } from '~/utils/fetchers'

/**
 * Company names and sectors are fetched in the layout, not in the page: a layout is not rendered again
 * when the page's parameters change, so they are sent to the browser once.
 */
export default async function DerivativesLayout({ children }: { children: React.ReactNode }) {
  return <AssetInfoProvider info={await fetchAssetInfo()}>{children}</AssetInfoProvider>
}
