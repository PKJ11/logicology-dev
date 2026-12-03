// Security headers sent with every response. These do not change how pages look.
// A full Content-Security-Policy (script/style sources) is not set yet because the site loads
// GA, Meta Pixel, Razorpay, Firebase reCAPTCHA and YouTube; only the safe directives are used.
const securityHeaders = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" }, // block clickjacking from other sites
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  poweredByHeader: false,

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "plus.unsplash.com" },
      { protocol: "https", hostname: "ik.imagekit.io" },
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "www.logicology.in" },
    ],
  },

  // 301/308 redirects for URLs from the old WordPress site that are still in Google's index.
  // Add any further "Not found (404)" URLs from Search Console → Pages here.
  async redirects() {
    return [
      { source: "/category/kids", destination: "/games", permanent: true },
      { source: "/category/:slug*", destination: "/products", permanent: true },
      { source: "/tag/:slug*", destination: "/blog", permanent: true },
      { source: "/summer2024", destination: "/summer2026", permanent: true },
      { source: "/summer2024/:path*", destination: "/summer2026", permanent: true },
      { source: "/portfolios", destination: "/about", permanent: true },
      { source: "/portfolios/:path*", destination: "/about", permanent: true },
      { source: "/portfolio/:path*", destination: "/about", permanent: true },
      { source: "/shop", destination: "/products", permanent: true },
      { source: "/contact", destination: "/contact-us", permanent: true },
      { source: "/about-us", destination: "/about", permanent: true },

      // Duplicate Logicoland URLs → the single Logicoland product page.
      { source: "/books/logicoland", destination: "/books/logicoland-series", permanent: true },
      {
        source: "/books/logicoland-volume-1",
        destination: "/books/logicoland-series",
        permanent: true,
      },
      { source: "/logicoland-volume-1", destination: "/books/logicoland-series", permanent: true },

      // Renamed team page (camelCase → lowercase).
      { source: "/about/teamMembers", destination: "/about/team", permanent: true },
      { source: "/about/teammembers", destination: "/about/team", permanent: true },

      // Old blog CTA targets that never existed.
      { source: "/games/board-games", destination: "/games", permanent: true },
      { source: "/games/digital", destination: "/speed-maths", permanent: true },
    ];
  },
};

export default nextConfig;
