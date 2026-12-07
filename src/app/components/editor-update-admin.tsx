"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import SpinRing from "./spin-ring";

type Release = {
  id: string;
  version: string;
  channel: "stable" | "preview";
  notes: string;
  required: boolean;
  published: boolean;
  fileName: string;
  fileSize: number;
  createdAt: string;
};

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + " MB";
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + " GB";
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export default function EditorUpdateAdmin({ releases }: { releases: Release[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const publishedCount = releases.filter((item) => item.published).length;
  const previewCount = releases.filter((item) => item.channel === "preview").length;
  const totalSize = releases.reduce((sum, item) => sum + item.fileSize, 0);
  const latest = releases[0];

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending("publish");
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/editor/update", { method: "POST", body: new FormData(form) });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setError(data.message || "发布失败。");
        setPending("");
        return;
      }
      form.reset();
      setMessage(data.message || "编辑器更新版本已发布。");
      setPending("");
      router.refresh();
    } catch {
      setError("发布失败，网络没有连上。");
      setPending("");
    }
  }

  async function changeRelease(id: string, action: "toggle" | "delete", version: string) {
    if (action === "delete" && !window.confirm("确定永久删除版本 " + version + "？对应 ZIP 文件也会从服务器删除，且无法恢复。")) return;
    setPending(action + ":" + id);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/editor/update/" + action, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setError(data.message || "操作失败。");
        setPending("");
        return;
      }
      setMessage(data.message || "已更新。");
      setPending("");
      router.refresh();
    } catch {
      setError("操作失败，网络没有连上。");
      setPending("");
    }
  }

  return (
    <div>
      <div className="mt-8 grid gap-3 sm:grid-cols-4">
        {[
          [String(releases.length), "总版本"],
          [String(publishedCount), "发布中"],
          [String(previewCount), "预览通道"],
          [formatSize(totalSize), "累计体积"],
        ].map(([value, label]) => (
          <div key={label} className="border border-[#1d1d1f]/10 px-4 py-4">
            <p className="text-2xl font-semibold">{value}</p>
            <p className="mt-1 text-sm text-[#6e6e73]">{label}</p>
          </div>
        ))}
      </div>

      {latest ? (
        <p className="mt-6 text-sm text-[#6e6e73]">
          当前最新 {latest.version} · {latest.channel === "preview" ? "预览版" : "稳定版"} · {formatTime(latest.createdAt)}
        </p>
      ) : (
        <p className="mt-6 text-sm text-[#6e6e73]">还没有发布过编辑器更新。</p>
      )}

      {message ? <p className="mt-6 border border-[#1d1d1f]/15 px-4 py-3 text-sm text-[#1d1d1f]">{message}</p> : null}
      {error ? <p className="mt-6 notice notice-alert">{error}</p> : null}

      <form onSubmit={onSubmit} className="mt-8 border-t border-[#1d1d1f]/10 pt-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-semibold">发布新版本</h2>
            <p className="mt-2 text-sm leading-7 text-[#6e6e73]">只接受 ZIP。相同版本和通道再次上传会替换原更新包。</p>
          </div>
          <button type="submit" disabled={pending === "publish"} aria-busy={pending === "publish"} className="inline-flex h-11 items-center justify-center gap-2 bg-[#0066cc] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-50">
            {pending === "publish" ? <SpinRing /> : null}
            {pending === "publish" ? "发布中" : "发布更新"}
          </button>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span>版本号</span>
            <input name="version" required placeholder="例如 1.1.0" className="mt-2 h-12 w-full border border-[#1d1d1f]/15 px-3 outline-none focus:border-[#0066cc]" />
          </label>
          <label className="block text-sm">
            <span>通道</span>
            <select name="channel" className="mt-2 h-12 w-full border border-[#1d1d1f]/15 bg-white px-3 outline-none focus:border-[#0066cc]">
              <option value="stable">稳定版</option>
              <option value="preview">预览版</option>
            </select>
          </label>
          <label className="block text-sm sm:col-span-2">
            <span>更新包</span>
            <input name="update_package" type="file" accept=".zip,application/zip" required className="mt-2 block w-full text-sm" />
          </label>
          <label className="block text-sm sm:col-span-2">
            <span>更新说明</span>
            <textarea name="notes" rows={6} placeholder="新增功能、修复内容和兼容提醒。" className="mt-2 min-h-32 w-full border border-[#1d1d1f]/15 px-3 py-3 text-sm leading-7 outline-none focus:border-[#0066cc]" />
          </label>
          <label className="flex min-h-12 items-center gap-3 text-sm sm:col-span-2">
            <input type="checkbox" name="is_required" value="1" className="accent-[#0066cc]" />
            <span>强制更新</span>
          </label>
        </div>
      </form>

      <section className="mt-12 border-t border-[#1d1d1f]/10 pt-8">
        <h2 className="text-2xl font-semibold">版本列表</h2>
        <p className="mt-2 text-sm leading-7 text-[#6e6e73]">停用后客户端清单里不再出现。删除会同时移除记录和 ZIP 文件。</p>
        <div className="mt-6 overflow-x-auto border border-[#1d1d1f]/10">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-[#1d1d1f]/10 text-[#6e6e73]">
              <tr>
                <th className="px-4 py-3 font-medium">版本</th>
                <th className="px-4 py-3 font-medium">通道</th>
                <th className="px-4 py-3 font-medium">文件</th>
                <th className="px-4 py-3 font-medium">状态</th>
                <th className="px-4 py-3 font-medium">时间</th>
                <th className="px-4 py-3 font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {releases.map((release) => (
                <tr key={release.id} className="border-b border-[#1d1d1f]/10 align-top last:border-b-0">
                  <td className="px-4 py-4">
                    <p className="font-medium">{release.version}</p>
                    {release.notes ? <p className="mt-1 max-w-xs text-[#6e6e73]">{release.notes.slice(0, 80)}</p> : null}
                  </td>
                  <td className="px-4 py-4">{release.channel === "preview" ? "预览版" : "稳定版"}</td>
                  <td className="px-4 py-4">
                    <p className="max-w-[220px] truncate font-medium">{release.fileName}</p>
                    <p className="mt-1 text-[#6e6e73]">{formatSize(release.fileSize)}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p>{release.published ? "发布中" : "已停用"}</p>
                    {release.required ? <p className="mt-1 text-[#0066cc]">强制</p> : null}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap">{formatTime(release.createdAt)}</td>
                  <td className="px-4 py-4">
                    <div className="flex gap-2">
                      <button type="button" disabled={pending === "toggle:" + release.id} onClick={() => changeRelease(release.id, "toggle", release.version)} className="h-10 border border-[#1d1d1f]/15 px-3 text-sm transition-colors hover:border-[#0066cc] hover:text-[#0066cc] disabled:opacity-50">
                        {release.published ? "停用" : "发布"}
                      </button>
                      <button type="button" disabled={pending === "delete:" + release.id} onClick={() => changeRelease(release.id, "delete", release.version)} className="h-10 border border-[#0066cc] px-3 text-sm text-[#0066cc] transition-colors hover:bg-[#0066cc] hover:text-white disabled:opacity-50">
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {releases.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-[#6e6e73]">还没有发布过编辑器更新。</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
