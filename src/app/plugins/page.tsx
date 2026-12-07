import type { Metadata } from "next";
import SiteFooter from "../components/site-footer";
import SiteNav from "../components/site-nav";
import { listPublicPlugins, pluginCategories } from "@/lib/editor-plugin-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "插件商城 | EMC 官方网站",
  description: "EMC 通用编辑器插件商城",
};

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}

export default async function PluginsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string }>;
}) {
  const params = await searchParams;
  const query = params.q || "";
  const category = params.category || "";
  const plugins = await listPublicPlugins({ query, category, sort: "latest" });

  return (
    <main>
      <SiteNav />
      <section className="band band-parchment">
        <div className="band-inner">
          <h1 className="band-title">插件商城</h1>
          <p className="band-copy">EMC 通用编辑器可以直接安装这里发布的插件。</p>
          <form action="/plugins" className="search-row">
            <input name="q" defaultValue={query} placeholder="搜索插件" className="search-input" />
            <select name="category" defaultValue={category} className="search-input">
              <option value="">全部分类</option>
              {pluginCategories.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <button type="submit" className="btn-primary">筛选</button>
          </form>
          {plugins.length === 0 ? <p className="band-copy">没有符合条件的插件。</p> : null}
          <div className="store-grid store-grid-4">
            {plugins.map((plugin) => (
              <a key={plugin.id} href={"/plugins/" + plugin.id} className="store-card">
                {plugin.icon_url ? (
                  <span className="store-mark"><img src={plugin.icon_url} alt="" /></span>
                ) : (
                  <span className="store-mark">{plugin.name.slice(0, 1)}</span>
                )}
                <h3>{plugin.name}</h3>
                <p>{plugin.summary || plugin.description || plugin.plugin_id}</p>
                <span className="text-link">v{plugin.version} · {formatSize(plugin.file_size)}</span>
              </a>
            ))}
          </div>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
