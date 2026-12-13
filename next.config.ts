import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output: kleine Docker-image zonder volledige node_modules.
  output: "standalone",
  experimental: {
    // CSV-bestanden en foto's van kasticketten uploaden.
    serverActions: { bodySizeLimit: "15mb" },
    proxyClientMaxBodySize: "15mb",
  },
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
