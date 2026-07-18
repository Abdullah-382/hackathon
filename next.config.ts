import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  typescript: { ignoreBuildErrors: false },
  eslint: { ignoreDuringBuilds: true },
  // The call bridge holds long-lived `ws` sockets server-side; keep it out of the bundle.
  serverExternalPackages: ['ws'],
};

export default nextConfig;
