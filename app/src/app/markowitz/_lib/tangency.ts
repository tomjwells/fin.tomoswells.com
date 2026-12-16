import type { MPTData, TangencyPortfolio } from './mpt'

type FrontierPoint = MPTData['efficient_frontier'][number]

/** variance = a R^2 + b R + c, as a function of the portfolio return R. */
type Parabola = { a: number; b: number; c: number }

/** The parabola through three (return, variance) points, or null if two of the returns coincide. */
function fitVariance(p0: FrontierPoint, p1: FrontierPoint, p2: FrontierPoint): Parabola | null {
  const [x0, x1, x2] = [p0.return_, p1.return_, p2.return_]
  const [y0, y1, y2] = [p0.risk ** 2, p1.risk ** 2, p2.risk ** 2]
  const d01 = x0 - x1
  const d02 = x0 - x2
  const d12 = x1 - x2
  if (d01 === 0 || d02 === 0 || d12 === 0) return null

  // Lagrange interpolation, collected into powers of R.
  const l0 = y0 / (d01 * d02)
  const l1 = -y1 / (d01 * d12)
  const l2 = y2 / (d02 * d12)
  return {
    a: l0 + l1 + l2,
    b: -(l0 * (x1 + x2) + l1 * (x0 + x2) + l2 * (x0 + x1)),
    c: l0 * x1 * x2 + l1 * x0 * x2 + l2 * x0 * x1,
  }
}

const varianceAt = ({ a, b, c }: Parabola, R: number): number => a * R * R + b * R + c

/**
 * The return at which the line from (0, r) touches the curve: the stationary point of the squared Sharpe ratio
 * (R - r)^2 / (a R^2 + b R + c). Setting its derivative to zero gives 2 (a R^2 + b R + c) = (R - r)(2 a R + b),
 * which is linear in R:  R = -(2 c + b r) / (b + 2 a r).
 */
function tangentReturn({ a, b, c }: Parabola, r: number): number | null {
  const denominator = b + 2 * a * r
  if (Math.abs(denominator) < 1e-12) return null
  return -(2 * c + b * r) / denominator
}

/** Weights at return R on the straight line through two frontier portfolios (also used to extrapolate). */
function weightsAt(lo: FrontierPoint, hi: FrontierPoint, R: number): number[] {
  const t = (R - lo.return_) / (hi.return_ - lo.return_)
  return lo.weights.map((w, i) => w + t * ((hi.weights[i] ?? w) - w))
}

/**
 * The tangency portfolio for risk-free rate `r`, computed in the browser from the frontier the API already returned,
 * so that changing the rate does not need a round trip to the backend. Returns null if the frontier is too short to use.
 *
 * Short selling allowed: exact. The frontier is spanned by any two of its portfolios (two-fund theorem), so weights are
 * linear in the return and the variance is one parabola in the return along the whole frontier, including outside the
 * sampled range.
 *
 * Long-only: an approximation. Weights are linear in the return only between corner portfolios, so each segment between
 * neighbouring frontier points is treated as linear, with the variance taken from the parabola through the three
 * nearest points. Against the backend's exact answer for 100 assets the Sharpe ratio agreed to 4 decimals and the
 * weights to within 0.15 percentage points.
 */
export function estimateTangency(frontier: FrontierPoint[], r: number, allowShortSelling: boolean): TangencyPortfolio | null {
  const first = frontier[0]
  const last = frontier[frontier.length - 1]
  if (frontier.length < 3 || !first || !last) return null

  if (allowShortSelling) {
    const middle = frontier[Math.floor(frontier.length / 2)]
    const parabola = middle ? fitVariance(first, middle, last) : null
    const R = parabola ? tangentReturn(parabola, r) : null
    if (!parabola || R === null) return null
    const variance = varianceAt(parabola, R)
    if (!(variance > 0)) return null
    return { return_: R, risk: Math.sqrt(variance), weights: weightsAt(first, last, R) }
  }

  const candidates: TangencyPortfolio[] = []
  const consider = (candidate: TangencyPortfolio) => candidates.push(candidate)

  for (let i = 0; i < frontier.length - 1; i++) {
    const lo = frontier[i]
    const hi = frontier[i + 1]
    if (!lo || !hi || hi.return_ === lo.return_) continue

    // The frontier points themselves are exact.
    consider(lo)
    consider(hi)

    // Between them, look for the tangent point on the local parabola.
    const centre = Math.min(Math.max(i, 1), frontier.length - 2)
    const [p0, p1, p2] = [frontier[centre - 1], frontier[centre], frontier[centre + 1]]
    const parabola = p0 && p1 && p2 ? fitVariance(p0, p1, p2) : null
    const R = parabola ? tangentReturn(parabola, r) : null
    if (!parabola || R === null || R <= lo.return_ || R >= hi.return_) continue
    const variance = varianceAt(parabola, R)
    if (variance > 0) consider({ return_: R, risk: Math.sqrt(variance), weights: weightsAt(lo, hi, R) })
  }

  const sharpe = (p: TangencyPortfolio) => (p.return_ - r) / p.risk
  return candidates.reduce<TangencyPortfolio | null>((best, candidate) => (!best || sharpe(candidate) > sharpe(best) ? candidate : best), null)
}
