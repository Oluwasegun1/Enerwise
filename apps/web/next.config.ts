import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['@node-rs/argon2'],
  transpilePackages: [
    '@enerwise/ui',
    '@enerwise/contracts',
    '@enerwise/energy-engine',
    '@enerwise/economics-engine',
    '@enerwise/equipment-catalog',
  ],
};

export default nextConfig;
