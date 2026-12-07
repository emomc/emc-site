import LogoutButton from "./logout-button";
import { getCurrentUser } from "@/lib/auth-session";
import Link from "next/link";

const navItems = [
  { label: "首页", href: "/" },
  { label: "项目中心", href: "/projects" },
];

function UserFace({ name, avatarUrl, large = false }: { name: string; avatarUrl: string; large?: boolean }) {
  const className = large ? "drawer-face avatar-fallback" : "global-nav__face avatar-fallback";
  if (avatarUrl) {
    return <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className={large ? "drawer-face" : "global-nav__face"} />;
  }
  return <span className={className}>{name.slice(0, 1) || "E"}</span>;
}

export default async function SiteNav() {
  const user = await getCurrentUser();
  const items = [
    ...navItems,
    ...(user?.role === "super" ? [{ label: "编辑器更新", href: "/editor/updates" }] : []),
    ...(user?.role === "super" ? [{ label: "插件发布", href: "/editor/plugins" }] : []),
  ];

  return (
    <>
      <input id="menu-toggle" type="checkbox" className="menu-toggle-control" aria-label="打开菜单" />

      <nav aria-label="主导航" className="global-nav">
        <div className="global-nav__inner">
          <Link href="/" className="global-nav__logo">EMC</Link>
          <div className="global-nav__links">
            {items.map((item) => (
              <a key={item.href} href={item.href}>{item.label}</a>
            ))}
          </div>
          <div className="global-nav__side">
            {user ? (
              <a href="/account" className="global-nav__account">
                <UserFace name={user.name} avatarUrl={user.avatarUrl} />
                <span>{user.name}</span>
              </a>
            ) : (
              <>
                <a href="/login" className="global-nav__signin">登录</a>
                <a href="/register" className="btn-primary btn-compact">注册</a>
              </>
            )}
            <label htmlFor="menu-toggle" className="global-nav__menu" aria-label="打开菜单"><span /></label>
          </div>
        </div>
      </nav>

      <div className="menu-drawer">
        <label htmlFor="menu-toggle" aria-label="关闭菜单" className="menu-drawer__backdrop" />
        <aside aria-label="展开菜单" className="menu-drawer__panel">
          <div className="drawer-head">
            <span className="global-nav__logo">EMC</span>
            <label htmlFor="menu-toggle">关闭</label>
          </div>
          <div className="drawer-body">
            {user ? (
              <a href="/account" className="drawer-account">
                <UserFace name={user.name} avatarUrl={user.avatarUrl} large />
                <span>
                  <strong>{user.name}</strong>
                  <p className="tile-copy" style={{ margin: 0 }}>{user.email || (user.qqBound ? "QQ 登录" : "未绑定邮箱")}</p>
                </span>
              </a>
            ) : null}
            <div className="drawer-links">
              {items.map((item) => (
                <a key={item.href} href={item.href}>{item.label}</a>
              ))}
            </div>
            {user ? (
              <div style={{ marginTop: 20 }}>
                <LogoutButton className="btn-secondary btn-block" />
              </div>
            ) : (
              <div className="cta-row" style={{ justifyContent: "stretch", marginTop: 20 }}>
                <a href="/login" className="btn-secondary" style={{ flex: 1 }}>登录</a>
                <a href="/register" className="btn-primary" style={{ flex: 1 }}>注册</a>
              </div>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
