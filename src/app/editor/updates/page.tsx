import type { Metadata } from "next";
import { redirect } from "next/navigation";
import EditorUpdateAdmin from "../../components/editor-update-admin";
import SiteFooter from "../../components/site-footer";
import SiteNav from "../../components/site-nav";
import { getCurrentUser } from "@/lib/auth-session";
import { listEditorReleases } from "@/lib/editor-update-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "编辑器更新 | EMC 官方网站",
  description: "发布 EMC 通用编辑器更新包",
};

export default async function EditorUpdatesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/editor/updates");
  if (user.role !== "super") redirect("/");
  const releases = await listEditorReleases();

  return (
    <main className="min-h-screen bg-[#f5f5f7] text-[#1d1d1f]">
      <SiteNav />
      <section className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 sm:py-16 lg:px-12">
        <div className="border-b border-[#1d1d1f]/15 pb-8">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#0066cc]">Editor Release</p>
          <h1 className="mt-3 text-4xl font-semibold">通用编辑器远程更新</h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-[#6e6e73]">上传客户端 ZIP 更新包。编辑器读取稳定版或预览版清单，校验哈希后下载。</p>
        </div>
        <EditorUpdateAdmin releases={releases} />
      </section>
      <SiteFooter />
    </main>
  );
}
