import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  outputFileTracingIncludes: {
    "/api/proposal-pdf": [
      "./node_modules/@sparticuz/chromium/bin/**/*",
    ],
  },
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: {
    serverActions: {
      // The default is 1 MB, which a company logo (up to 4 MB, see CompanyLogoField) outgrows.
      bodySizeLimit: "5mb",
    },
  },
  devIndicators: {
    position: "bottom-right",
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "bayshore.nyc3.digitaloceanspaces.com",
      },
    ],
  },

  async headers() {
    return [
      {
        // All app pages — never let the CDN or browser serve a stale HTML page
        source: "/((?!_next/static|_next/image|favicon.ico).*)",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, no-cache, must-revalidate",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
