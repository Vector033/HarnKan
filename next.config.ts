import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The badge sits on top of the bottom tab bar on phones.
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The slip reader ships TypeScript source from the workspace.
  transpilePackages: ["@harnkan/slip-reader"],
  // Local OCR fallback (used when there is no GEMINI_API_KEY) runs in Node only.
  serverExternalPackages: ["tesseract.js", "sharp"],
  // tesseract.js starts its OCR worker from a file path, which file tracing
  // cannot follow, so ship the worker and everything it requires explicitly.
  outputFileTracingIncludes: {
    "/api/slips": [
      "./node_modules/tesseract.js/**/*",
      "./node_modules/tesseract.js-core/**/*",
      "./node_modules/{bmp-js,idb-keyval,is-url,node-fetch,regenerator-runtime,wasm-feature-detect,zlibjs}/**/*",
      "./node_modules/{whatwg-url,tr46,webidl-conversions}/**/*",
    ],
  },
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  async headers() {
    const dev = process.env.NODE_ENV === "development";
    let supabaseOrigin = "https://*.supabase.co";
    let supabaseWs = "wss://*.supabase.co";
    if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
      try {
        const u = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
        supabaseOrigin = u.origin;
        supabaseWs = `${u.protocol === "https:" ? "wss:" : "ws:"}//${u.host}`;
      } catch {
        // Fallback to wildcard Supabase origin if build env is malformed.
      }
    }
    const staticCsp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      `connect-src 'self' ${supabaseOrigin} ${supabaseWs}`,
      "worker-src 'self'",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      ...(dev ? [] : ["upgrade-insecure-requests"]),
    ].join("; ");

    const baselineHeaders = [
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      // Invite codes live in /join/ URLs; never leak them to other sites.
      { key: "Referrer-Policy", value: "same-origin" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      ...(process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production"
        ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
        : []),
    ];

    return [
      {
        // Baseline for every response, API routes included. Dynamic routes (/t/*, /join/*, /settings/*)
        // receive a per-request nonce CSP in src/proxy.ts.
        source: "/:path*",
        headers: baselineHeaders,
      },
      ...["/", "/demo", "/privacy"].map((source) => ({
        source,
        headers: [{ key: "Content-Security-Policy", value: staticCsp }],
      })),
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
