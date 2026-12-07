import { createMDX } from "fumadocs-mdx/next";

const nextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ["codex.emomc.cn"],
};

const withMDX = createMDX();

export default withMDX(nextConfig);
