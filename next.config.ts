import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false, // the badge would float on the desktop inside the companion window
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
