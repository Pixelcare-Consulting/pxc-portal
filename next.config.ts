import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: ['47.250.53.233'],
  experimental: {
    serverActions: { bodySizeLimit: '50mb', allowedOrigins: ['47.250.53.233'] },
    //! the proxy cuts request bodies at 10mb by default, which breaks editor video uploads (up to 100mb)
    proxyClientMaxBodySize: '100mb'
  }
}

export default nextConfig
