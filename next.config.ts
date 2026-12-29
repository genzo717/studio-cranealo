import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: true,
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_VERCEL_BLOB_API_URL: "https://blob.vercel-storage.com",
  },
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
