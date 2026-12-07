import type { Metadata } from "next";
import Link from "next/link";
import SiteFooter from "../components/site-footer";
import SiteNav from "../components/site-nav";
import { projectCategories, projects } from "@/lib/project-catalog";

export const metadata: Metadata = {
  title: "项目中心 | EMC 官方网站",
  description: "搜索并浏览 EMC 项目。",
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] || "" : value || "";
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; category?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = firstValue(params.q).trim().slice(0, 80);
  const requestedCategory = firstValue(params.category);
  const category = projectCategories.some((item) => item.id === requestedCategory)
    ? requestedCategory
    : "all";
  const normalizedQuery = query.toLowerCase();
  const filteredProjects = projects.filter((project) => {
    const matchesCategory = category === "all" || project.categoryId === category;
    const searchText = [
      project.name,
      project.category,
      project.platform,
      project.summary,
      ...project.tags,
    ].join(" ").toLowerCase();
    return matchesCategory && (!normalizedQuery || searchText.includes(normalizedQuery));
  });

  return (
    <main>
      <SiteNav />
      <section className="band band-parchment">
        <div className="band-inner">
          <p className="eyebrow">EMC</p>
          <h1 className="band-title">项目中心</h1>
          <p className="band-copy">按分类浏览，或搜索项目名称、平台与功能。</p>

          <form action="/projects" method="get" role="search" className="project-search">
            <label className="project-search-field">
              <span>搜索项目</span>
              <input
                type="search"
                name="q"
                defaultValue={query}
                placeholder="例如：ETPA、Velocity、编辑器"
                className="search-input"
              />
            </label>
            <label className="project-search-field">
              <span>项目分类</span>
              <select name="category" defaultValue={category} className="search-input">
                {projectCategories.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
            <div className="project-search-actions">
              <button type="submit" className="btn-primary">搜索</button>
              {query || category !== "all" ? (
                <Link href="/projects" className="text-link">清除筛选</Link>
              ) : null}
            </div>
          </form>

          <p className="project-result-count">找到 {filteredProjects.length} 个项目</p>
          {filteredProjects.length ? (
            <div className="project-list">
              {filteredProjects.map((project) => (
                  <Link
                    className="project-card"
                    href={project.href}
                    key={project.slug}
                    aria-labelledby={`project-${project.slug}-title`}
                  >
                    <div className="project-card-heading">
                      <span className="project-mark" aria-hidden="true">{project.mark}</span>
                      <div className="project-card-title">
                        <p className="project-category">{project.category} <span aria-hidden="true">·</span> {project.platform}</p>
                        <h2 id={`project-${project.slug}-title`}>{project.name}</h2>
                      </div>
                    </div>
                    <p className="project-card-summary">{project.summary}</p>
                    <ul className="project-tags" aria-label="项目关键词">
                      {project.tags.map((tag) => <li key={tag}>{tag}</li>)}
                    </ul>
                  </Link>
              ))}
            </div>
          ) : (
            <div className="project-empty">
              <h2>没有找到匹配项目</h2>
              <p>试试其他关键词或分类。</p>
            </div>
          )}
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
