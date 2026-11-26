import type { NextConfig } from "next";

// The web app forwards /api/* to the FastAPI backend, so browsers, the laptop extension and the Android app
// all use ONE address (e.g. http://192.168.68.101:3000/api on the local network). The backend itself only
// listens on this computer, so it doesn't need its own firewall opening.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/:path*` }];
  },
};

export default nextConfig;
