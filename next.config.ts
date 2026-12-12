import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Standalone output: kleine Docker-image zonder volledige node_modules.
  output: "standalone",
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
