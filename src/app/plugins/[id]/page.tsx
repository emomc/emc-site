import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteFooter from "../../components/site-footer";
import SiteNav from "../../components/site-nav";
import { getPublishedPlugin, listPluginVersions, parsePluginId } from "@/lib/editor-plugin-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "插件详情 | EMC 官方网站",
  description: "EMC 通用编辑器插件",
};

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}

export default async function PluginDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const plugin = await getPublishedPlugin(parsePluginId(id));
  if (!plugin) notFound();
  const versions = await listPluginVersions(plugin.plugin_id);

  return (
    <main>
      <SiteNav />
      <article className="band">
        <div className="band-inner" style={{ maxWidth: 980 }}>
          <Link href="/plugins" className="text-link">返回商城</Link>
          <div style={{ paddingTop: 28 }}>
            {plugin.icon_url ? (
              <span className="store-mark"><img src={plugin.icon_url} alt="" /></span>
            ) : (
              <span className="store-mark">{plugin.name.slice(0, 1)}</span>
            )}
            <p className="tile-kicker" style={{ marginTop: 20 }}>{plugin.category}</p>
            <h1 className="band-title">{plugin.name}</h1>
            <p className="tile-copy">v{plugin.version} · {plugin.author || "未署名"} · {formatSize(plugin.file_size)} · {plugin.downloads} 次下载</p>
            <div className="cta-row">
              <a href={plugin.download_url} className="btn-primary">下载</a>
            </div>
          </div>
          {plugin.summary ? <p className="band-copy">{plugin.summary}</p> : null}
          {plugin.description ? <p className="band-copy" style={{ whiteSpace: "pre-wrap" }}>{plugin.description}</p> : null}
          <div className="choice-grid">
            {[...plugin.mc_versions, ...plugin.loaders].map((item) => (
              <span key={item} className="choice-chip">{item}</span>
            ))}
          </div>
          {versions.length > 1 ? (
            <div className="store-card" style={{ marginTop: 36 }}>
              <h2>版本</h2>
              {versions.map((item) => (
                <a key={item.id} href={"/plugins/" + item.id} className="text-link" style={{ display: "flex", justifyContent: "space-between", paddingTop: 12 }}>
                  <span>v{item.version}</span>
                  <span>{formatSize(item.file_size)}</span>
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </article>
      <SiteFooter />
    </main>
  );
}
