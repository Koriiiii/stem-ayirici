/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "export", // static site → served by the local backend inside the desktop app
  images: { unoptimized: true },
};
export default nextConfig;
