"use client";

import Link from "next/link";
import { type FormEvent, useRef, useState } from "react";
import SpinRing from "./spin-ring";

type AuthMode = "register" | "login" | "verify" | "forgot" | "reset";

const inputClassName =
  "mt-2 h-12 w-full min-w-0 border border-[#1d1d1f]/15 bg-white px-4 text-sm text-[#1d1d1f] outline-none transition-colors placeholder:text-[#7a7a7a] focus:border-[#0066cc]";

function goTo(path: string) {
  window.location.assign(path);
}

function formActionFor(mode: AuthMode) {
  if (mode === "register") return "/api/auth/register";
  if (mode === "forgot") return "/api/auth/forgot-password";
  if (mode === "reset") return "/api/auth/reset-password";
  if (mode === "verify") return "/api/auth/resend-verification";
  return "/api/auth/login";
}

export default function AuthPanel({
  mode,
  initialEmail = "",
  initialStatus = "",
  initialError = "",
  initialToken = "",
  initialNext = "",
}: {
  mode: AuthMode;
  initialEmail?: string;
  initialStatus?: string;
  initialError?: string;
  initialToken?: string;
  initialNext?: string;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(initialStatus);
  const [error, setError] = useState(initialError);
  const busyRef = useRef(false);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      if ((mode === "register" || mode === "reset") && password !== confirmPassword) {
        setError("两次输入的密码不一致。");
        return;
      }

      const endpoint = formActionFor(mode);
      const body =
        mode === "register"
          ? { name, email, password, confirmPassword }
          : mode === "forgot" || mode === "verify"
            ? { email }
            : mode === "reset"
              ? { token: initialToken, password, confirmPassword }
              : { email, password, next: initialNext };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      });
      const raw = await response.text();
      let data: { message?: string; delivered?: boolean; email?: string; code?: string; next?: string } = {};
      try {
        data = raw ? (JSON.parse(raw) as typeof data) : {};
      } catch {
        setError("服务器返回了无法解析的结果。");
        return;
      }

      if (!response.ok) {
        if (mode === "login" && data.code === "EMAIL_NOT_VERIFIED") {
          goTo("/verify-email?email=" + encodeURIComponent(data.email || email));
          return;
        }
        if (mode === "register" && data.code === "MAIL_FAILED") {
          goTo("/verify-email?status=mail&email=" + encodeURIComponent(data.email || email));
          return;
        }
        setError(data.message || "操作失败，请稍后再试。");
        return;
      }

      if (mode === "register" || mode === "verify") {
        goTo("/verify-email?sent=1&email=" + encodeURIComponent(data.email || email));
        return;
      }
      if (mode === "forgot") {
        setMessage(data.message || "如果该邮箱已注册，重置链接已经发送。");
        return;
      }
      if (mode === "reset") {
        goTo("/login?reset=1");
        return;
      }
      goTo(data.next || initialNext || "/account");
    } catch {
      setError("网络连接失败，请确认服务正在运行。");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const submitLabel =
    busy
      ? "处理中..."
      : mode === "register"
        ? "发送邮箱确认"
        : mode === "forgot"
          ? "发送重置邮件"
          : mode === "reset"
            ? "设置新密码"
            : mode === "verify"
              ? "重新发送确认邮件"
              : "登录 EMC";

  return (
    <form action={formActionFor(mode)} method="post" onSubmit={submitAuth} className="space-y-5">
      {mode === "reset" ? <input type="hidden" name="token" value={initialToken} /> : null}
      {mode === "login" && initialNext ? <input type="hidden" name="next" value={initialNext} /> : null}
      {mode === "login" || mode === "register" ? (
        <div className="space-y-4">
          <a
            href={"/api/auth/qq/start?intent=login&next=" + encodeURIComponent(initialNext || "/account")}
            className="btn-secondary btn-block"
          >
            使用 QQ 登录
          </a>
          <div className="flex items-center gap-3 text-xs text-[#7a7a7a]">
            <span className="h-px flex-1 bg-[#1d1d1f]/10" />
            或使用邮箱
            <span className="h-px flex-1 bg-[#1d1d1f]/10" />
          </div>
        </div>
      ) : null}
      {mode === "register" ? (
        <label className="block text-sm font-medium text-[#1d1d1f]">
          昵称
          <input className={inputClassName} name="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="EMC 玩家" autoComplete="nickname" required minLength={2} maxLength={40} />
        </label>
      ) : null}
      {mode !== "reset" ? (
        <label className="block text-sm font-medium text-[#1d1d1f]">
          邮箱
          <input className={inputClassName} name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email" required />
        </label>
      ) : null}
      {mode === "register" || mode === "login" || mode === "reset" ? (
        <label className="block text-sm font-medium text-[#1d1d1f]">
          {mode === "reset" ? "新密码" : "密码"}
          <input className={inputClassName} name="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="至少 8 位，包含字母和数字" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8} />
        </label>
      ) : null}
      {mode === "register" || mode === "reset" ? (
        <label className="block text-sm font-medium text-[#1d1d1f]">
          确认密码
          <input className={inputClassName} name="confirmPassword" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="再次输入密码" autoComplete="new-password" required minLength={8} />
        </label>
      ) : null}
      {error ? (
        <p className="notice notice-alert" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="notice" role="status">
          {message}
        </p>
      ) : null}
      {mode === "verify" && !message ? (
        <p className="text-sm leading-7 text-[#6e6e73]">账号尚未激活。请打开邮箱中的确认链接，完成验证后再登录。</p>
      ) : null}
      <button type="submit" disabled={busy} aria-busy={busy} className="inline-flex h-12 w-full items-center justify-center gap-2 bg-[#0066cc] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85 disabled:cursor-wait disabled:opacity-50">
        {busy ? <SpinRing /> : null}
        {submitLabel}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1d1d1f]/10 pt-5 text-sm text-[#6e6e73]">
        {mode === "register" ? (
          <span>
            已有账号？
            <Link href="/login" className="text-[#0066cc] hover:underline">直接登录</Link>
          </span>
        ) : null}
        {mode === "login" ? (
          <>
            <span>
              还没有账号？
              <Link href="/register" className="text-[#0066cc] hover:underline">立即注册</Link>
            </span>
            <Link href="/forgot-password" className="hover:text-[#0066cc]">忘记密码</Link>
          </>
        ) : null}
        {mode === "forgot" || mode === "reset" ? (
          <span>
            想起密码了？
            <Link href="/login" className="text-[#0066cc] hover:underline">返回登录</Link>
          </span>
        ) : null}
        {mode === "verify" ? (
          <span>
            已经完成验证？
            <Link href="/login" className="ml-1 text-[#0066cc] hover:underline">返回登录</Link>
          </span>
        ) : null}
      </div>
    </form>
  );
}
