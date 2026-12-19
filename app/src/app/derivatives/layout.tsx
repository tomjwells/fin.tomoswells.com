import { AssetInfoProvider } from '~/utils/AssetInfoContext'
import { fetchAssetInfo, fetchLatestPrices } from '~/utils/fetchers'
import { LatestPricesProvider } from './_components/OptionParamsContext'

/**
 * Company names, sectors and latest prices are fetched in the layout, not in the page: a layout is not rendered again
 * when the page's parameters change, so they are sent to the browser once.
 */
export default async function DerivativesLayout({ children }: { children: React.ReactNode }) {
  const [info, prices] = await Promise.all([fetchAssetInfo(), fetchLatestPrices()])
  return (
    <AssetInfoProvider info={info}>
      <LatestPricesProvider prices={prices}>{children}</LatestPricesProvider>
    </AssetInfoProvider>
  )
}
