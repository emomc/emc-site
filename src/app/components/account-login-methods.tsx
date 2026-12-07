"use client";

import { type FormEvent, useState } from "react";

const inputClassName = "mt-2 h-12 w-full border border-[#1d1d1f]/15 bg-white px-4 text-sm text-[#1d1d1f] outline-none transition-colors placeholder:text-[#7a7a7a] focus:border-[#0066cc]";

export default function AccountLoginMethods({
  email,
  qqBound,
  qqNickname,
  canUnbind,
}: {
  email: string;
  qqBound: boolean;
  qqNickname: string;
  canUnbind: boolean;
}) {
  const [bindEmail, setBindEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    if (password !== confirmPassword) {
      setBusy(false);
      setError("两次输入的密码不一致。");
      return;
    }
    try {
      const response = await fetch("/api/auth/bind-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: bindEmail, password, confirmPassword }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(data.message || "绑定失败，请稍后再试。");
        return;
      }
      setMessage(data.message || "确认邮件已发送。");
    } catch {
      setError("网络连接失败，请稍后再试。");
    } finally {
      setBusy(false);
    }
  }

  async function unbind() {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/auth/qq/unbind", { method: "POST" });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(data.message || "解除绑定失败。");
        return;
      }
      window.location.assign("/account?qq=unbound");
    } catch {
      setError("网络连接失败，请稍后再试。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 border-t border-[#1d1d1f]/10 pt-6">
      <p className="text-[11px] uppercase tracking-[0.2em] text-[#7a7a7a]">Login Methods</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="border border-[#1d1d1f]/10 p-4">
          <p className="text-xs text-[#7a7a7a]">邮箱密码</p>
          <p className="mt-2 truncate text-sm font-medium">{email || "未绑定"}</p>
        </div>
        <div className="border border-[#1d1d1f]/10 p-4">
          <p className="text-xs text-[#7a7a7a]">QQ</p>
          <p className="mt-2 truncate text-sm font-medium">{qqBound ? qqNickname || "已绑定" : "未绑定"}</p>
        </div>
      </div>
      {qqBound ? (
        canUnbind ? (
          <button type="button" onClick={unbind} disabled={busy} className="h-12 border border-[#1d1d1f]/15 px-5 text-sm font-medium text-[#1d1d1f] transition-colors hover:border-[#0066cc] hover:text-[#0066cc] disabled:opacity-50">
            解除 QQ 绑定
          </button>
        ) : (
          <p className="text-sm leading-6 text-[#6e6e73]">当前只有 QQ 可以登录。绑定邮箱并设置密码后，才能解除 QQ。</p>
        )
      ) : (
        <a href="/api/auth/qq/start?intent=bind&next=/account" className="btn-secondary">绑定 QQ</a>
      )}
      {!email ? (
        <form onSubmit={submitEmail} className="space-y-4">
          <label className="block text-sm font-medium text-[#1d1d1f]">
            绑定邮箱
            <input className={inputClassName} type="email" value={bindEmail} onChange={(event) => setBindEmail(event.target.value)} placeholder="name@example.com" required />
          </label>
          <label className="block text-sm font-medium text-[#1d1d1f]">
            登录密码
            <input className={inputClassName} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="至少 8 位，包含字母和数字" required minLength={8} />
          </label>
          <label className="block text-sm font-medium text-[#1d1d1f]">
            确认密码
            <input className={inputClassName} type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={8} />
          </label>
          <button type="submit" disabled={busy} className="h-12 bg-[#0066cc] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85 disabled:opacity-50">
            {busy ? "发送中..." : "发送绑定邮件"}
          </button>
        </form>
      ) : null}
      {error ? <p className="notice notice-alert" role="alert">{error}</p> : null}
      {message ? <p className="notice" role="status">{message}</p> : null}
    </div>
  );
}
