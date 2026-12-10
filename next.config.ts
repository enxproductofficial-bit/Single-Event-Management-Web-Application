import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: [
    "pdfkit",
    "exceljs",
    "archiver",
    "nodemailer",
    "bcryptjs",
    "razorpay",
    "@aws-sdk/client-s3",
  ],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
