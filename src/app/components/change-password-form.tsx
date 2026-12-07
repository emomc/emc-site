"use client";

import { type FormEvent, useState } from "react";
import SpinRing from "./spin-ring";

const inputClassName = "mt-2 h-12 w-full border border-[#1d1d1f]/15 bg-white px-4 text-sm text-[#1d1d1f] outline-none transition-colors placeholder:text-[#7a7a7a] focus:border-[#0066cc]";

export default function ChangePasswordForm({ hasPassword = true }: { hasPassword?: boolean }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");

    if (newPassword !== confirmPassword) {
      setBusy(false);
      setError("两次输入的密码不一致。");
      return;
    }

    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(data.message || "修改失败，请稍后再试。");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMessage(data.message || "密码已更新。");
    } catch {
      setError("网络连接失败，请稍后再试。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 border-t border-[#1d1d1f]/10 pt-6">
      <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a7a]">{hasPassword ? "Change Password" : "Set Password"}</p>
      {hasPassword ? (
        <label className="block text-sm font-medium text-[#1d1d1f]">
          当前密码
          <input className={inputClassName} type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required minLength={8} />
        </label>
      ) : null}
      <label className="block text-sm font-medium text-[#1d1d1f]">
        {hasPassword ? "新密码" : "登录密码"}
        <input className={inputClassName} type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="至少 8 位，包含字母和数字" required minLength={8} />
      </label>
      <label className="block text-sm font-medium text-[#1d1d1f]">
        确认新密码
        <input className={inputClassName} type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={8} />
      </label>
      {error ? <p className="notice notice-alert" role="alert">{error}</p> : null}
      {message ? <p className="notice" role="status">{message}</p> : null}
      <button type="submit" disabled={busy} aria-busy={busy} className="inline-flex h-12 items-center justify-center gap-2 bg-[#0066cc] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-50">
        {busy ? <SpinRing /> : null}
        {busy ? "保存中..." : hasPassword ? "更新密码" : "设置密码"}
      </button>
    </form>
  );
}
