import type { Metadata } from "next";
import { redirect } from "next/navigation";
import PluginMarketAdmin from "../../components/plugin-market-admin";
import SiteFooter from "../../components/site-footer";
import SiteNav from "../../components/site-nav";
import { getCurrentUser } from "@/lib/auth-session";
import { listAdminPlugins, pluginCategories, pluginLoaders, pluginMinecraftVersions } from "@/lib/editor-plugin-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "插件发布 | EMC 官方网站",
  description: "发布 EMC 通用编辑器插件",
};

export default async function EditorPluginsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/editor/plugins");
  if (user.role !== "super") redirect("/");
  const plugins = await listAdminPlugins();

  return (
    <main className="min-h-screen bg-[#f5f5f7] text-[#1d1d1f]">
      <SiteNav />
      <section className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12">
        <div className="border-b border-[#1d1d1f]/15 pb-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#0066cc]">Plugin Market</p>
          <h1 className="mt-3 text-4xl font-semibold">编辑器插件发布</h1>
        </div>
        <PluginMarketAdmin plugins={plugins} categories={pluginCategories} minecraftVersions={pluginMinecraftVersions} loaders={pluginLoaders} />
      </section>
      <SiteFooter />
    </main>
  );
}
