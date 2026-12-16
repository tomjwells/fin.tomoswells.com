import NextLink from 'next/link'
import { Card, Heading, Text, Link } from '@radix-ui/themes'

import { Disclosure, DisclosureTrigger, DisclosurePanel } from './Disclosure'
import { Tex } from './Tex'
import { panelBackground } from '../_lib/styles'

const DERIVATION_PDF_URL = 'https://github.com/tomjwells/finance/blob/master/mathematics/Markowitz_Theory.pdf'
const PYTHON_SOURCE_URL = 'https://github.com/tomjwells/finance/blob/master/modules/markowitz/main.py'

const r = String.raw


// globals.css gives size-2 text a 30px line height, which is too loose for these dense paragraphs.
const compactText = '[--line-height-2:22px]'

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <Card className={`!px-5 !py-3 my-2.5 ${compactText}`} style={panelBackground}>
      {children}
    </Card>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className='flex gap-3.5 my-3'>
      {/* The colour is set inline because the global `* { border-color }` rule in globals.css overrides Tailwind's border colour utilities. */}
      <div className='flex-none flex items-center justify-center w-[22px] h-[22px] rounded-full border text-[11px] text-gray-400' style={{ borderColor: 'rgba(255, 255, 255, 0.25)' }}>
        {n}
      </div>
      <div className='flex-1 min-w-0'>
        <Heading size='1'>{title}</Heading>
        {children}
      </div>
    </div>
  )
}

function P({ children }: { children: React.ReactNode }) {
  return (
    <Text as='p' size='2' className='my-1'>
      {children}
    </Text>
  )
}

export default function Methodology() {
  return (
    <section className={`mt-1 mb-6 ${compactText}`}>
      {/* One size below the page's main sections (Results, Tangency Portfolio Metrics), and its two subsections one size below the input headings: this section is background reading. */}
      <Heading size='4' mb='1'>
        Methodology
      </Heading>
      <Text as='p' size='2' mb='3'>
        The efficient frontier and tangency portfolio of Markowitz’s Modern Portfolio Theory (MPT) are computed from historical daily returns of the chosen assets. The{' '}
        <Link asChild>
          <NextLink target='_blank' href={PYTHON_SOURCE_URL}>
            Python implementation
          </NextLink>
        </Link>{' '}
        is available on GitHub.
      </Text>

      <Disclosure>
        <Heading size='2'>Short-sales allowed</Heading>
        <ul className='list-disc pl-5 my-1.5 space-y-1'>
          <li>
            <Text size='2'>The short-sales allowed problem admits a closed-form solution, using Lagrange multipliers to implement the constraints.</Text>
          </li>
          <li>
            <Text size='2'>
              For detail, see the{' '}
              <Link asChild>
                <NextLink target='_blank' href={DERIVATION_PDF_URL}>
                  full derivation (PDF)
                </NextLink>
              </Link>
              , or <DisclosureTrigger>see a sketch here</DisclosureTrigger>
            </Text>
          </li>
        </ul>
        <DisclosurePanel>
          <Panel>
            <Step n={1} title='Inputs'>
              <P>
                Daily simple returns <Tex tex={r`\mathbf{r}_t`} /> are computed from adjusted closing prices. Expected returns and the covariance matrix are the annualized sample
                estimates over the date range:
              </P>
              <Tex block tex={r`\boldsymbol{\mu} = 252\,\bar{\mathbf{r}}, \qquad \Sigma = 252\,\widehat{\operatorname{Cov}}(\mathbf{r}_t).`} />
            </Step>
            <Step n={2} title='Efficient frontier'>
              <P>
                For each target return <Tex tex={r`R_p`} />, the frontier portfolio is the set of weights <Tex tex={r`\mathbf{w}`} /> with the smallest variance:
              </P>
              <Tex
                block
                tex={r`\min_{\mathbf{w}}\ \tfrac12\,\mathbf{w}^{\mathsf T}\Sigma\,\mathbf{w} \quad\text{subject to}\quad \mathbf{w}^{\mathsf T}\boldsymbol{\mu}=R_p,\quad \mathbf{w}^{\mathsf T}\mathbf{e}=1,`}
              />
              <P>
                where <Tex tex={r`\mathbf{e}`} /> is a vector of ones. Minimizing with Lagrange multipliers <Tex tex={r`\lambda_1,\lambda_2`} /> gives
              </P>
              <Tex block tex={r`\mathbf{w}=\lambda_1\,\Sigma^{-1}\boldsymbol{\mu}+\lambda_2\,\Sigma^{-1}\mathbf{e}, \qquad \sigma_p^2=\frac{f R_p^2-2cR_p+a}{d},`} />
              <P>
                where <Tex tex={r`a=\boldsymbol{\mu}^{\mathsf T}\Sigma^{-1}\boldsymbol{\mu}`} />, <Tex tex={r`c=\boldsymbol{\mu}^{\mathsf T}\Sigma^{-1}\mathbf{e}`} />,{' '}
                <Tex tex={r`f=\mathbf{e}^{\mathsf T}\Sigma^{-1}\mathbf{e}`} />, <Tex tex={r`d=af-c^2`} />, <Tex tex={r`\lambda_1=(fR_p-c)/d`} /> and{' '}
                <Tex tex={r`\lambda_2=(a-cR_p)/d`} />.
              </P>
            </Step>
            <Step n={3} title='Tangency portfolio'>
              <P>
                The frontier portfolio with the highest Sharpe ratio <Tex tex={r`(\mathbf{w}^{\mathsf T}\boldsymbol{\mu}-r_f)\big/\sqrt{\mathbf{w}^{\mathsf T}\Sigma\,\mathbf{w}}`} />,
                where <Tex tex={r`r_f`} /> is the risk-free rate:
              </P>
              <Tex block tex={r`\mathbf{w}^{*}=\frac{\Sigma^{-1}(\boldsymbol{\mu}-r_f\mathbf{e})}{\mathbf{e}^{\mathsf T}\Sigma^{-1}(\boldsymbol{\mu}-r_f\mathbf{e})}.`} />
            </Step>
          </Panel>
        </DisclosurePanel>
      </Disclosure>

      <Disclosure>
        <Heading size='2' mt='4'>
          Long-only
        </Heading>
        <ul className='list-disc pl-5 my-1.5 space-y-1'>
          <li>
            <Text size='2'>
              With a long-only constraint (<Tex tex={r`\mathbf{w}\ge 0`} />), the problem no longer has a closed-form solution. Since the objective is convex quadratic with linear
              constraints, it can be formulated and solved as a convex quadratic program (QP) using CVXOPT.
            </Text>
          </li>
          <li>
            <Text size='2'>
              <DisclosureTrigger>QP formulation for CVXOPT</DisclosureTrigger>
            </Text>
          </li>
        </ul>
        <DisclosurePanel>
          <Panel>
            <P>CVXOPT&apos;s quadratic programming solver takes a problem in the form</P>
            <Tex
              block
              tex={r`\min_{\mathbf{x}}\ \tfrac12\,\mathbf{x}^{\mathsf T}P\,\mathbf{x}+\mathbf{q}^{\mathsf T}\mathbf{x} \quad\text{subject to}\quad G\mathbf{x}\preceq\mathbf{h},\quad A\mathbf{x}=\mathbf{b}.`}
            />
            <P>
              <b>Efficient frontier.</b> Solved for each target return <Tex tex={r`R_p`} />, with <Tex tex={r`\mathbf{x}=\mathbf{w}`} /> and
            </P>
            <Tex
              block
              tex={r`P=\Sigma,\quad \mathbf{q}=\mathbf{0},\quad G=-I,\quad \mathbf{h}=\mathbf{0},\quad A=\begin{pmatrix}\boldsymbol{\mu}^{\mathsf T}\\ \mathbf{e}^{\mathsf T}\end{pmatrix},\quad \mathbf{b}=\begin{pmatrix}R_p\\ 1\end{pmatrix}.`}
            />
            <P>
              <b>Tangency portfolio.</b> The ratio <Tex tex={r`(\boldsymbol{\mu}-r_f\mathbf{e})^{\mathsf T}\mathbf{x}\big/\sqrt{\mathbf{x}^{\mathsf T}\Sigma\,\mathbf{x}}`} /> does not
              change when <Tex tex={r`\mathbf{x}`} /> is scaled. So its numerator is fixed at 1, the variance is minimized, and the result is rescaled to sum to one:
            </P>
            <Tex
              block
              tex={r`P=2\Sigma,\quad \mathbf{q}=\mathbf{0},\quad G=-I,\quad \mathbf{h}=\mathbf{0},\quad A=(\boldsymbol{\mu}-r_f\mathbf{e})^{\mathsf T},\quad \mathbf{b}=1,\qquad \mathbf{w}^{*}=\frac{\mathbf{x}}{\mathbf{e}^{\mathsf T}\mathbf{x}}.`}
            />
          </Panel>
        </DisclosurePanel>
      </Disclosure>
    </section>
  )
}

const METRIC_DEFINITIONS = [
  r`\text{Sharpe}=\frac{R_p-r_f}{\sigma_p},`,
  r`\text{Sortino}=\frac{R_p-r_f}{\sigma_D},`,
  r`\sigma_D^2=\frac{252}{T}\sum_{t=1}^{T}\min\!\Bigl(0,\ r_{p,t}-\frac{r_f}{252}\Bigr)^{2},`,
]

/** The "Definitions" dropdown shown under the "Tangency Portfolio Metrics" heading. */
export function MetricDefinitions() {
  return (
    <Disclosure defaultOpen>
      <Text size='2'>
        <DisclosureTrigger>Definitions</DisclosureTrigger>
      </Text>
      <DisclosurePanel>
        <Panel>
          {/* Side by side where the line fits (it needs about 690px), otherwise one under the other. */}
          <div className='hidden lg:block'>
            <Tex block tex={METRIC_DEFINITIONS.join(r` \qquad `)} />
          </div>
          <div className='lg:hidden'>
            {METRIC_DEFINITIONS.map((tex) => (
              <Tex key={tex} block tex={tex} />
            ))}
          </div>
          <P>
            where <Tex tex={r`R_p`} /> and <Tex tex={r`\sigma_p`} /> are the tangency portfolio&apos;s expected return and volatility, <Tex tex={r`r_{p,t}`} /> is its return on day{' '}
            <Tex tex={r`t`} />, and <Tex tex={r`T`} /> is the number of days.
          </P>
        </Panel>
      </DisclosurePanel>
    </Disclosure>
  )
}
