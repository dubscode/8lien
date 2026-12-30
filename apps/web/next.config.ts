import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@8lien/auth', '@8lien/db', '@8lien/game'],
  // Keeps `next dev` from writing its managed blocks into AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false }
};

export default nextConfig;
