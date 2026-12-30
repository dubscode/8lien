import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@8lien/auth', '@8lien/db', '@8lien/game']
};

export default nextConfig;
