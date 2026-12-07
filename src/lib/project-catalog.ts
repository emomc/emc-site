export const projects = [
  {
    slug: "etpa",
    name: "ETPA",
    categoryId: "minecraft-plugin",
    category: "Minecraft 插件",
    platform: "Velocity",
    version: "0.1.0-SNAPSHOT",
    summary: "Velocity 代理跨服核心插件框架，提供跨服消息 API 与跨服 TPA 服务。",
    tags: ["Minecraft", "Velocity", "跨服消息", "跨服传送", "Java 17"],
    mark: "ETPA",
    href: "/projects/etpa",
    githubUrl: "https://github.com/emomc/etpa",
  },
  {
    slug: "plugin-market",
    name: "插件商城",
    categoryId: "emc-tools",
    category: "EMC 工具",
    platform: "通用编辑器",
    summary: "浏览、搜索并下载 EMC 通用编辑器插件。",
    tags: ["插件市场", "编辑器扩展", "下载"],
    mark: "EMC",
    href: "/plugins",
  },
] as const;

export const projectCategories = [
  { id: "all", label: "全部分类" },
  ...Array.from(new Set(projects.map((project) => project.categoryId))).map((id) => ({
    id,
    label: projects.find((project) => project.categoryId === id)?.category || id,
  })),
];

export const etpaProject = projects.find((project) => project.slug === "etpa")!;
