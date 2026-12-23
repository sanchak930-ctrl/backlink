import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Parent folders contain other lockfiles, so state the project root explicitly.
  outputFileTracingRoot: __dirname,
  // The outreach page used to live at /outreach.
  redirects: async () => [{ source: "/outreach", destination: "/", permanent: false }],
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
