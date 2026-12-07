"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";

const inputClassName =
  "mt-2 h-12 w-full min-w-0 border border-[#1d1d1f]/15 bg-white px-4 text-sm text-[#1d1d1f] outline-none transition-colors placeholder:text-[#7a7a7a] focus:border-[#0066cc]";

function formatRemain(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
}

export default function VerifyWaiting({
  initialEmail = "",
  initialNotice = "",
}: {
  initialEmail?: string;
  initialNotice?: string;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [notice, setNotice] = useState(initialNotice);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"pending" | "verified" | "expired" | "none">("pending");
  const [remainMs, setRemainMs] = useState(10 * 60 * 1000);
  const expiresAtRef = useRef<number | null>(null);
  const busyRef = useRef(false);

  async function refreshStatus(nextEmail = email) {
    if (!nextEmail) return;
    try {
      const response = await fetch("/api/auth/verification-status?email=" + encodeURIComponent(nextEmail), {
        headers: { Accept: "application/json" },
      });
      const data = (await response.json()) as { status?: string; expiresAt?: string | null };
      if (data.status === "verified") {
        setStatus("verified");
        setError("");
        return;
      }
      if (data.status === "expired") {
        setStatus("expired");
        setRemainMs(0);
        return;
      }
      if (data.status === "pending" && data.expiresAt) {
        const remain = new Date(data.expiresAt).getTime() - Date.now();
        expiresAtRef.current = new Date(data.expiresAt).getTime();
        setRemainMs(Math.max(0, remain));
        setStatus(remain <= 0 ? "expired" : "pending");
      }
    } catch {
      // keep current waiting state if polling fails
    }
  }

  useEffect(() => {
    void refreshStatus(initialEmail);
    const poll = window.setInterval(() => {
      void refreshStatus();
    }, 3000);
    const tick = window.setInterval(() => {
      if (!expiresAtRef.current) return;
      const remain = expiresAtRef.current - Date.now();
      setRemainMs(Math.max(0, remain));
      if (remain <= 0) setStatus((current) => (current === "verified" ? current : "expired"));
    }, 250);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEmail]);

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await response.json()) as { message?: string; email?: string; delivered?: boolean; expiresAt?: string };
      if (!response.ok) {
        setError(data.message || "重新发送失败，请稍后再试。");
        return;
      }
      setNotice(data.delivered === false ? data.message || "确认邮件发送失败，请稍后重试。" : "新的确认邮件已发送，请在 10 分钟内完成验证。");
      if (data.expiresAt) {
        expiresAtRef.current = new Date(data.expiresAt).getTime();
        setRemainMs(Math.max(0, expiresAtRef.current - Date.now()));
        setStatus("pending");
      } else {
        await refreshStatus(data.email || email);
      }
    } catch {
      setError("网络连接失败，请稍后再试。");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  if (status === "verified") {
    return (
      <div className="space-y-5">
        <p className="notice" role="status">
          注册成功，邮箱已经验证，账号已创建。
        </p>
        <Link href={"/login?email=" + encodeURIComponent(email)} className="flex h-12 w-full items-center justify-center bg-[#0066cc] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85">
          立即登录
        </Link>
        <p className="text-sm text-[#6e6e73]">
          暂时不想登录？
          <Link href="/" className="ml-1 text-[#0066cc] hover:underline">
            返回首页
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form action="/api/auth/resend-verification" method="post" onSubmit={resend} className="space-y-5">
      <label className="block text-sm font-medium text-[#1d1d1f]">
        邮箱
        <input className={inputClassName} name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email" required />
      </label>

      <div className="border border-[#1d1d1f]/10 px-4 py-5 text-center">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#7a7a7a]">{status === "expired" ? "Link Expired" : "Valid For"}</p>
        <p className="mt-2 font-mono text-4xl font-semibold tracking-[0.08em] text-[#1d1d1f]">{formatRemain(remainMs)}</p>
        <p className="mt-2 text-sm text-[#6e6e73]">{status === "expired" ? "确认链接已过期，请重新发送。" : "请在倒计时结束前点击邮件里的确认链接。"}</p>
      </div>

      {notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="notice notice-alert" role="alert">
          {error}
        </p>
      ) : null}

      <button type="submit" disabled={busy} className="h-12 w-full bg-[#0066cc] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-85 disabled:cursor-wait disabled:opacity-50">
        {busy ? "发送中..." : "重新发送确认邮件"}
      </button>
    </form>
  );
}
