/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    // The screen scripts keep fixed file names, so browsers must revalidate them after a deploy.
    return ['/services/:path*', '/modules/:path*'].map((source) => ({
      source,
      headers: [{ key: 'Cache-Control', value: 'no-cache' }],
    }));
  },
};

export default nextConfig;
