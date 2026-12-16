import katex from 'katex'
import 'katex/dist/katex.min.css'

/**
 * Renders a LaTeX string to HTML on the server with KaTeX (no client-side JS).
 * Invalid LaTeX throws, so a typo fails the build instead of reaching the page.
 */
export function Tex({ tex, block = false }: { tex: string; block?: boolean }) {
  const html = katex.renderToString(tex, { displayMode: block, throwOnError: true })

  if (block) return <div className='my-2.5 overflow-x-auto overflow-y-hidden' dangerouslySetInnerHTML={{ __html: html }} />
  return <span dangerouslySetInnerHTML={{ __html: html }} />
}
