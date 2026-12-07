"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import SpinRing from "./spin-ring";

type PluginRow = {
  id: number;
  plugin_id: string;
  name: string;
  version: string;
  category: string;
  author: string;
  downloads: number;
  file_size: number;
  fileName: string;
  published_at: string;
  icon_url: string;
};

type MenuState = {
  x: number;
  y: number;
  plugin: PluginRow | null;
};

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / 1024 / 1024).toFixed(1) + " MB";
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

function groupPlugins(plugins: PluginRow[]) {
  const grouped = new Map<string, PluginRow[]>();
  for (const plugin of plugins) {
    const versions = grouped.get(plugin.plugin_id) || [];
    versions.push(plugin);
    grouped.set(plugin.plugin_id, versions);
  }
  return [...grouped.values()]
    .map((versions) => {
      const ordered = [...versions].sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at) || b.id - a.id);
      return { latest: ordered[0], versions: ordered };
    })
    .sort((a, b) => Date.parse(b.latest.published_at) - Date.parse(a.latest.published_at) || b.latest.id - a.latest.id);
}

export default function PluginMarketAdmin({
  plugins,
  categories,
  minecraftVersions,
  loaders,
}: {
  plugins: PluginRow[];
  categories: readonly string[];
  minecraftVersions: readonly string[];
  loaders: readonly string[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const groups = groupPlugins(plugins);

  useEffect(() => {
    if (!menu && !uploadOpen) return;
    function closeMenu() {
      setMenu(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenu(null);
        setUploadOpen(false);
      }
    }
    function onPointer(event: Event) {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-plugin-menu]")) return;
      setMenu(null);
    }
    window.addEventListener("scroll", closeMenu, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("scroll", closeMenu, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [menu, uploadOpen]);

  function openMenu(event: React.MouseEvent, plugin: PluginRow | null) {
    event.preventDefault();
    event.stopPropagation();
    if (plugin) setSelectedId(plugin.id);
    const width = 176;
    const height = plugin ? 132 : 44;
    setMenu({
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - width - 8)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - height - 8)),
      plugin,
    });
  }

  function openUpload() {
    setMenu(null);
    setError("");
    setUploadOpen(true);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending("publish");
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/editor/plugins", { method: "POST", body: new FormData(form) });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setError(data.message || "发布失败。");
        setPending("");
        return;
      }
      form.reset();
      setMessage(data.message || "插件已发布。");
      setPending("");
      setUploadOpen(false);
      router.refresh();
    } catch {
      setError("发布失败，网络没有连上。");
      setPending("");
    }
  }

  async function removePlugin(plugin: PluginRow) {
    setMenu(null);
    if (!window.confirm("确定删除 " + plugin.name + " " + plugin.version + "？对应插件包也会从服务器删除。")) return;
    setPending("delete:" + plugin.id);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/editor/plugins/delete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: plugin.id }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setError(data.message || "删除失败。");
        setPending("");
        return;
      }
      setMessage(data.message || "已删除。");
      setPending("");
      if (selectedId === plugin.id) setSelectedId(null);
      router.refresh();
    } catch {
      setError("删除失败，网络没有连上。");
      setPending("");
    }
  }

  return (
    <div className="mt-6">
      {message ? <p className="mb-4 border border-[#1d1d1f]/15 px-4 py-3 text-sm">{message}</p> : null}
      {error && !uploadOpen ? <p className="mb-4 notice notice-alert">{error}</p> : null}

      <section
        className="min-h-[calc(100vh-220px)]"
        onContextMenu={(event) => openMenu(event, null)}
        onClick={() => setMenu(null)}
      >
        <div className="flex h-12 items-center justify-between">
          <p className="text-sm text-[#6e6e73]">{groups.length} 个插件 · {plugins.length} 个版本</p>
          <button
            type="button"
            title="上传插件"
            aria-label="上传插件"
            onClick={openUpload}
            className="flex h-8 w-8 items-center justify-center border border-[#1d1d1f]/15 text-lg leading-none text-[#1d1d1f] transition-colors hover:border-[#0066cc] hover:text-[#0066cc]"
          >
            +
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {groups.map((group) => (
            <article key={group.latest.plugin_id} className="rounded-lg border border-[#1d1d1f]/10 bg-white p-4" onContextMenu={(event) => openMenu(event, null)}>
              <div className="flex items-start gap-3">
                {group.latest.icon_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={group.latest.icon_url} alt="" className="h-12 w-12 shrink-0 rounded-md border border-[#1d1d1f]/10 object-cover" />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-[#1d1d1f]/10 text-lg font-semibold">{group.latest.name.slice(0, 1)}</span>
                )}
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold">{group.latest.name}</h2>
                  <p className="mt-1 truncate text-sm text-[#6e6e73]">{group.latest.plugin_id}</p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-5 text-[#7a7a7a]">{group.latest.category} · {group.latest.author || "未署名"} · {group.latest.downloads} 次下载</p>
              <div className="mt-4 divide-y divide-[#1d1d1f]/10 border-t border-[#1d1d1f]/10">
                {group.versions.map((plugin) => (
                  <button
                    key={plugin.id}
                    type="button"
                    onClick={() => setSelectedId(plugin.id)}
                    onDoubleClick={() => { window.location.href = "/plugins/" + plugin.id; }}
                    onContextMenu={(event) => openMenu(event, plugin)}
                    className={"flex w-full items-center justify-between gap-3 py-2.5 text-left text-sm " + (selectedId === plugin.id ? "text-[#0066cc]" : "text-[#1d1d1f]")}
                  >
                    <span className="font-medium">v{plugin.version}</span>
                    <span className="shrink-0 text-xs text-[#7a7a7a]">{formatSize(plugin.file_size)} · {formatTime(plugin.published_at)}</span>
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
        {plugins.length === 0 ? (
          <button type="button" onClick={openUpload} className="mt-4 flex h-40 w-full items-center justify-center rounded-lg border border-dashed border-[#1d1d1f]/15 text-3xl text-[#1d1d1f]/30 transition-colors hover:text-[#0066cc]">
            +
          </button>
        ) : null}
      </section>

      {menu ? (
        <div
          role="menu"
          className="fixed z-50 w-44 border border-[#1d1d1f]/15 bg-white py-1"
          style={{ left: menu.x, top: menu.y }}
          data-plugin-menu=""
          onClick={(event) => event.stopPropagation()}
          onContextMenu={(event) => event.preventDefault()}
        >
          <button type="button" role="menuitem" onClick={openUpload} className="flex h-10 w-full items-center gap-2 px-3 text-left text-sm hover:bg-[#1d1d1f]/[0.05]">
            <span className="w-4 text-center text-base leading-none">+</span>
            <span>上传</span>
          </button>
          {menu.plugin ? (
            <>
              <a role="menuitem" href={"/plugins/" + menu.plugin.id} className="flex h-10 items-center px-3 text-sm hover:bg-[#1d1d1f]/[0.05]">打开</a>
              <button type="button" role="menuitem" disabled={pending === "delete:" + menu.plugin.id} onClick={() => menu.plugin && removePlugin(menu.plugin)} className="flex h-10 w-full items-center px-3 text-left text-sm hover:bg-[#1d1d1f]/[0.05] disabled:opacity-50">
                删除
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      {uploadOpen ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#1d1d1f]/35 px-4 py-8" onClick={() => setUploadOpen(false)} onContextMenu={(event) => event.preventDefault()}>
          <form onSubmit={onSubmit} onClick={(event) => event.stopPropagation()} className="w-full max-w-3xl border border-[#1d1d1f]/15 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-semibold">上传插件</h2>
              <button type="button" aria-label="关闭" onClick={() => setUploadOpen(false)} className="flex h-8 w-8 items-center justify-center text-lg leading-none text-[#6e6e73] hover:text-[#1d1d1f]">×</button>
            </div>
            {error ? <p className="mt-4 notice notice-alert">{error}</p> : null}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span>插件包</span>
                <input name="plugin_package" type="file" accept=".emcplugin" required className="mt-2 block w-full text-sm" />
              </label>
              <label className="block text-sm">
                <span>图标</span>
                <input name="plugin_icon" type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="mt-2 block w-full text-sm" />
              </label>
              <label className="block text-sm">
                <span>分类</span>
                <select name="category" className="mt-2 h-11 w-full border border-[#1d1d1f]/15 bg-white px-3 outline-none focus:border-[#0066cc]">
                  {categories.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label className="block text-sm">
                <span>作者</span>
                <input name="author" className="mt-2 h-11 w-full border border-[#1d1d1f]/15 px-3 outline-none focus:border-[#0066cc]" />
              </label>
              <label className="block text-sm sm:col-span-2">
                <span>简介</span>
                <input name="summary" maxLength={255} className="mt-2 h-11 w-full border border-[#1d1d1f]/15 px-3 outline-none focus:border-[#0066cc]" />
              </label>
              <label className="block text-sm sm:col-span-2">
                <span>说明</span>
                <textarea name="description" rows={4} className="mt-2 min-h-24 w-full border border-[#1d1d1f]/15 px-3 py-3 text-sm leading-7 outline-none focus:border-[#0066cc]" />
              </label>
            </div>
            <fieldset className="mt-5">
              <legend className="text-sm">MC 版本</legend>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {minecraftVersions.map((item) => (
                  <label key={item} className="flex min-h-10 items-center gap-2 border border-[#1d1d1f]/10 px-3 text-sm">
                    <input type="checkbox" name="mc_versions" value={item} className="accent-[#0066cc]" />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="mt-5">
              <legend className="text-sm">加载器</legend>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {loaders.map((item) => (
                  <label key={item} className="flex min-h-10 items-center gap-2 border border-[#1d1d1f]/10 px-3 text-sm">
                    <input type="checkbox" name="loaders" value={item} className="accent-[#0066cc]" />
                    <span>{item}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-6 flex justify-end">
              <button type="submit" disabled={pending === "publish"} aria-busy={pending === "publish"} className="inline-flex h-11 items-center justify-center gap-2 bg-[#0066cc] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-50">
                {pending === "publish" ? <SpinRing /> : null}
                {pending === "publish" ? "上传中" : "上传"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
