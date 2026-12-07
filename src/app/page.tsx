import Link from "next/link";
import SiteFooter from "./components/site-footer";
import SiteNav from "./components/site-nav";
import ParticleWordmark from "./components/particle-wordmark";
import { projects } from "@/lib/project-catalog";

export default function Home() {
  return (
    <main className="home-page">
      <SiteNav />
      <section className="home-brand" aria-labelledby="home-title">
        <div className="home-inner home-brand-inner">
          <p className="home-brand-kicker"><span /> EMC TEAM <i /> 公益开发</p>
          <h1 className="home-wordmark" id="home-title">EMC</h1>
          <div className="home-brand-bottom">
            <p className="home-brand-tagline">让创意落地，让创造惠及更多人。</p>
            <div className="home-brand-actions">
              <Link className="home-brand-link home-brand-link--primary" href="#about">
                认识 EMC <span aria-hidden="true" />
              </Link>
              <Link className="home-brand-link home-brand-link--secondary" href="#projects">
                查看目前项目
              </Link>
            </div>
          </div>
        </div>
        <ParticleWordmark />
      </section>

      <section className="home-about" id="about" aria-labelledby="home-about-title">
        <div className="home-inner">
          <p className="home-section-kicker">01 / 关于 EMC</p>
          <div className="home-about-layout">
            <h2 id="home-about-title">以公益开发，<br />连接技术与创作。</h2>
            <div className="home-about-copy">
              <p>
                EMC 是一支致力于公益开发的团队，项目方向涵盖网站、软件与游戏。
              </p>
              <p>
                我们从真实需求出发，把想法逐步做成可使用的数字项目，让技术与创意能够服务更多人。
              </p>
              <div className="home-disciplines" aria-label="EMC 涉及领域">
                <span><small>01</small><strong>网站</strong></span>
                <span><small>02</small><strong>软件</strong></span>
                <span><small>03</small><strong>游戏</strong></span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="home-projects" id="projects" aria-labelledby="home-projects-title">
        <div className="home-inner">
          <div className="home-section-heading">
            <div>
              <p className="home-section-kicker">02 / CURRENT PROJECTS</p>
              <h2 id="home-projects-title">目前的两个项目</h2>
            </div>
            <Link className="home-all-projects" href="/projects">
              全部项目 <span aria-hidden="true" />
            </Link>
          </div>
          <div className="home-project-grid">
            {projects.map((project, index) => (
              <Link className={`home-project home-project--${project.slug}`} href={project.href} key={project.slug}>
                <div className="home-project-topline">
                  <span className="home-project-index">0{index + 1}</span>
                  <span className="home-project-kind">{project.category}</span>
                  <span className="home-project-arrow" aria-hidden="true" />
                </div>
                <h3>{project.name}</h3>
                <p className="home-project-summary">{project.summary}</p>
                <div className="home-project-tags">
                  {project.tags.slice(0, 3).map((tag) => <span key={tag}>{tag}</span>)}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
