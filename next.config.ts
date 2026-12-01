import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: ['47.250.53.233'],
  experimental: {
    serverActions: { bodySizeLimit: '50mb', allowedOrigins: ['47.250.53.233'] }
  }
}

export default nextConfig
