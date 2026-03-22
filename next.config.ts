import type { NextConfig } from "next";

const isCapacitorBuild = process.env.BUILD_TARGET === "capacitor";

const nextConfig: NextConfig = {
  // Static export for Capacitor native builds only
  ...(isCapacitorBuild && { output: "export", trailingSlash: true }),

  async headers() {
    if (isCapacitorBuild) return [];
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
