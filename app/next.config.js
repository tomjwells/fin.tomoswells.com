import { fileURLToPath } from 'node:url'
import createJiti from 'jiti'

createJiti(fileURLToPath(import.meta.url))('./src/env.ts')

/** @type {import("next").NextConfig} */
const config = {
  // Self-contained server bundle for the Docker image (app/Dockerfile).
  output: 'standalone',
  rewrites: async () => {
    return [
      {
        source: '/api/tg/:path*',
        destination: '/api/tg/:path*',
      },
      {
        source: '/api/:path*',
        destination: process.env.NODE_ENV === 'development' ? 'http://127.0.0.1:8000/api/:path*' : `${process.env.API_URL}/api/:path*`,
      },
    ]
  },
}

export default config
