import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Spotify only accepts loopback IPs (not "localhost") as local redirect URIs, so local
  // sign-in lands on 127.0.0.1; let the dev server serve its scripts there.
  allowedDevOrigins: ["127.0.0.1"],
  images: {
    // Spotify cover art
    remotePatterns: [
      new URL("https://i.scdn.co/image/**"),
      new URL("https://image-cdn-ak.spotifycdn.com/image/**"),
      new URL("https://image-cdn-fa.spotifycdn.com/image/**"),
    ],
  },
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
