import type { NextConfig } from "next";

const apiProxy = process.env.API_PROXY_URL;

const nextConfig: NextConfig = {
  async rewrites() {
    if (!apiProxy) return [];
    return [
      {
        source: "/api/:path*",
        destination: `${apiProxy}/api/:path*`,
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
