"use client";

import { useState } from "react";

export default function LogoutButton({ className }: { className?: string }) {
  const [busy, setBusy] = useState(false);

  async function handleLogout() {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.assign("/");
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={busy}
      className={className || "btn-secondary"}
    >
      {busy ? "退出中..." : "退出登录"}
    </button>
  );
}
