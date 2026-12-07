import { RootProvider } from "fumadocs-ui/provider/next";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import SiteFooter from "../../components/site-footer";
import SiteNav from "../../components/site-nav";
import { etpaProject } from "@/lib/project-catalog";
import { source } from "@/lib/source";

const translations = {
  "Open Search(search trigger)(aria-label)": "搜索文档",
  "Search(search trigger)": "搜索文档",
  "Search(search dialog)": "搜索文档",
  "Close Search(search dialog)(aria-label)": "关闭搜索",
  "No results found(search dialog)": "没有匹配的文档",
  "On this page(table of contents)": "本页目录",
  "Copy Text(code block)(aria-label)": "复制代码",
  "Copied Text(code block)(aria-label)": "代码已复制",
  "Previous Page(pagination)": "上一页",
  "Next Page(pagination)": "下一页",
  displayName: "简体中文",
};

export default function EtpaLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <RootProvider
      theme={{ enabled: false }}
      search={{ options: { api: "/api/etpa-search" } }}
      i18n={{
        locale: "zh-CN",
        defaultLanguage: "zh-CN",
        translations,
      }}
    >
      <main className="etpa-wiki">
        <SiteNav />
        <DocsLayout
          tree={source.pageTree}
          nav={{ title: "ETPA 项目文档", url: "/projects/etpa" }}
          githubUrl={etpaProject.githubUrl}
          themeSwitch={{ enabled: false }}
        >
          {children}
        </DocsLayout>
        <SiteFooter />
      </main>
    </RootProvider>
  );
}
