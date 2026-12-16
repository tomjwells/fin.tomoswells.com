import z from 'zod'

/** The page's URL parameters. */
export const pageParamsSchema = z.object({
  assets: z.array(z.string()).optional().default([]),
  r: z.coerce.number().min(0).transform((v) => (v < 0 ? 0 : v)),
  startYear: z.coerce.number().min(1980).max(new Date().getFullYear()),
  endYear: z.coerce.number().min(1980).max(new Date().getFullYear()),
  allowShortSelling: z.enum(['true', 'false']).transform((value) => value === 'true'),
})
export type PageParams = z.infer<typeof pageParamsSchema>
