import type { NextConfig } from "next";

/**
 * Marketplace apps render inside a sandboxed iframe in SitecoreAI
 * (Page Builder at pages.sitecorecloud.io, app shell at app.sitecorecloud.io)
 * and the Cloud Portal (portal.sitecorecloud.io).
 */
const FRAME_ANCESTORS = [
  "'self'",
  "https://*.sitecorecloud.io",
  "https://*.sitecore.com",
].join(" ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: `frame-ancestors ${FRAME_ANCESTORS};` },
  // Sitecore Marketplace security checklist: HSTS with a minimum age of one year.
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
