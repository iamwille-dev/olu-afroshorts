const config = {
  basePath: "/studio",
  output: "standalone",
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "microphone=(),camera=()" },
          {
            key: "Content-Security-Policy",
            value:
              "frame-ancestors 'none'; object-src 'none'; base-uri 'none'; media-src 'self'; form-action 'self'",
          },
        ],
      },
    ];
  },
  async rewrites() {
    return process.env.STUDIO_DEV_API
      ? [
          {
            source: "/api/:path*",
            basePath: false,
            destination: process.env.STUDIO_DEV_API + "/api/:path*",
          },
        ]
      : [];
  },
};
export default config;
