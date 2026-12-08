
/** @type {import('next').NextConfig} */

const nextConfig = {
  // Source maps are exposed only by the ephemeral Lighthouse test server.
  // Normal production builds keep them disabled to avoid publishing source.
  productionBrowserSourceMaps: process.env.LIGHTHOUSE_SOURCE_MAPS === "true",

  output: "standalone",

  logging: {
    fetches: {
      fullUrl: true,
    },
  },

  async redirects() {
    return [
      {
        source: "/",
        destination: "/fa",
        permanent: true,
        basePath: false,
      },
      {
        source: "/:lang/citizen",
        destination: "/:lang/citizens",
        permanent: true,
      },
      {
        source: "/:lang/citizen/:id",
        destination: "/:lang/citizens/:id",
        permanent: true,
      },
      {
        source: "/:lang/citizens/:id/wallet-history",
        destination: "/:lang/citizens/:id/wallet",
        permanent: true,
      },
      {
        source: "/:lang/citizens/:id/features-summary",
        destination: "/:lang/citizens/:id/summary",
        permanent: true,
      },
      {
        source: "/:lang/citizen/rand-is/hm",
        destination: "/:lang/rand-id/hm",
        permanent: true,
      },
      {
        source: "/fa/version/V1.1.24",
        destination: "/fa/versions/V1.1.24",
        permanent: true,
      },
      {
        source: "/en/version/V1.1.24",
        destination: "/en/versions/V1.1.24",
        permanent: true,
      },
      {
        source: "/fa/version/V1.1.31",
        destination: "/fa/versions/V1.1.31",
        permanent: true,
      },
      {
        source: "/fa/version/V1.1.30",
        destination: "/fa/versions/V1.1.30",
        permanent: true,
      },
      {
        source: "/ru/version",
        destination: "/ru/versions",
        permanent: true,
      },
      {
        source: "/fa/education/categorys",
        destination: "/fa/education/category",
        permanent: true,
      },
    ];
  },

  async headers() {
    return [
      {
        source: "/data/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },

      {
        source: "/lang/:path*",
        headers: [
          {
            key: "Access-Control-Allow-Origin",
            value: "*",
          },
          {
            key: "Access-Control-Allow-Methods",
            value: "GET, OPTIONS",
          },
        ],
      },

      {
        source: "/uploads/calendars/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },

      {
        source: "/fonts/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },

      // Static first-page assets
      {
        source: "/firstpage/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },

  webpack(config) {
    config.module.rules.push({
      test: /\.(glb|gltf)$/,
      type: "asset/resource",
    });

    config.module.rules.push({
      test: /\.svg$/,
      use: [
        {
          loader: "@svgr/webpack",
          options: { icon: true },
        },
      ],
    });

    return config;
  },

  images: {
    // Disable server-side remote image optimization during isolated Playwright E2E runs.
    unoptimized: process.env.PLAYWRIGHT_E2E === "true",

    // Cache optimized remote gem images for 24 hours.
    minimumCacheTTL: 86400,
    deviceSizes: [320, 480, 640, 768, 1024, 1280, 1536],
    imageSizes: [16, 32, 64, 128, 256, 384, 512, 540, 600],
    qualities: [25, 50, 75],
    formats: ["image/avif", "image/webp"],

    remotePatterns: [
      { protocol: "https", hostname: "metarang.com", pathname: "/**" },
      { protocol: "https", hostname: "s3.metarang.com", pathname: "/**" },
      { protocol: "https", hostname: "api.metarang.com", pathname: "/**" },
      { protocol: "https", hostname: "dev-api.metarang.com", pathname: "/**" },
      { protocol: "http", hostname: "api.metarang.com", pathname: "/**" },
      { protocol: "https", hostname: "admin.metarang.com", pathname: "/**" },
      { protocol: "https", hostname: "dev-admin.metarang.com", pathname: "/**" },
      { protocol: "http", hostname: "admin.metarang.com", pathname: "/**" },

      { protocol: "https", hostname: "**.irpsc.com", pathname: "/**" },
      { protocol: "https", hostname: "rgb.irpsc.com" },
      { protocol: "http", hostname: "rgb.irpsc.com" },

      { protocol: "http", hostname: "localhost" },

      { protocol: "https", hostname: "frdevelop2.irpsc.com" },
      { protocol: "https", hostname: "supabase.com" },
      { protocol: "https", hostname: "3d.irpsc.com" },
      { protocol: "https", hostname: "dl.qzparadise.ir" },
    ],
  },
};

const withBundleAnalyzer = require("@next/bundle-analyzer")({
  enabled: process.env.ANALYZE === "true",
});

module.exports = withBundleAnalyzer(nextConfig);

