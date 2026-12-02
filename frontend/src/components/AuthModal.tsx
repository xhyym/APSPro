import { Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api, setToken } from "../api/client";
import type { User } from "../types";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (user: User) => void;
  onToast: (msg: string) => void;
}

export function AuthModal({ open, onClose, onSuccess, onToast }: AuthModalProps) {
  const [phone, setPhone] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [sendingSms, setSendingSms] = useState(false);
  const [devHint, setDevHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => {
      setCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  if (!open) return null;

  const isPhoneValid = /^1[3-9]\d{9}$/.test(phone.trim());

  const handleSendCode = async () => {
    if (!isPhoneValid) {
      onToast("请输入正确的 11 位中国大陆手机号");
      return;
    }
    setSendingSms(true);
    setDevHint(null);
    try {
      const res = await api.sendSmsCode(phone.trim());
      setCooldown(res.cooldown_seconds || 60);
      if (res.dev_code) {
        setDevHint(`当前为本地开发模式，测试验证码：${res.dev_code}`);
        onToast(`测试验证码已生成：${res.dev_code}`);
      } else {
        onToast("短信验证码已发送，请注意查收");
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "验证码发送失败");
    } finally {
      setSendingSms(false);
    }
  };

  const handleSmsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPhoneValid) {
      onToast("请输入正确的 11 位手机号");
      return;
    }
    if (!/^\d{6}$/.test(smsCode.trim())) {
      onToast("请输入 6 位数字验证码");
      return;
    }
    setLoading(true);
    try {
      const res = await api.smsLogin({ phone: phone.trim(), code: smsCode.trim() });
      setToken(res.access_token);
      onSuccess(res.user);
      onClose();
      onToast(
        res.is_new_user
          ? `欢迎加入 MemePop！已自动注册并赠送 ${res.user.credits} 体验积分`
          : `欢迎回来，${res.user.nickname}`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-3xl border-[1.5px] border-ink bg-white p-6 shadow-neo"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-ink-muted hover:bg-paper hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-brand px-3 py-1 text-xs font-black text-ink">
          <Sparkles className="h-3.5 w-3.5" />
          手机号一键登录即送 10 体验积分
        </div>
        <h3 className="mt-2.5 text-2xl font-black tracking-tight text-ink">登录 / 注册 MemePop</h3>

        <form onSubmit={handleSmsSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="text-xs font-bold text-ink-muted">手机号</label>
            <div className="mt-1 flex items-center rounded-xl border border-ink/15 bg-paper/60 px-3 focus-within:border-ink focus-within:bg-white">
              <span className="border-r border-ink/15 pr-2.5 text-sm font-bold text-ink-muted">+86</span>
              <input
                required
                type="tel"
                maxLength={11}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                placeholder="请输入 11 位手机号"
                className="w-full bg-transparent px-3 py-2.5 text-sm font-semibold text-ink outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-ink-muted">短信验证码</label>
            <div className="mt-1 flex gap-2">
              <input
                required
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={smsCode}
                onChange={(e) => setSmsCode(e.target.value.replace(/\D/g, ""))}
                placeholder="6 位数字验证码"
                className="flex-1 rounded-xl border border-ink/15 bg-paper/60 px-3.5 py-2.5 font-mono text-sm font-bold tracking-widest text-ink outline-none focus:border-ink focus:bg-white"
              />
              <button
                type="button"
                disabled={sendingSms || cooldown > 0 || !isPhoneValid}
                onClick={handleSendCode}
                className="shrink-0 rounded-xl border-[1.5px] border-ink bg-white px-4 py-2.5 text-xs font-black text-ink transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {cooldown > 0 ? `${cooldown}s 后重发` : sendingSms ? "发送中..." : "获取验证码"}
              </button>
            </div>
          </div>

          {devHint && (
            <div className="rounded-xl border border-pop/30 bg-pop-50 px-3.5 py-2 text-xs font-bold text-pop">
              {devHint}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl border-[1.5px] border-ink bg-brand py-3 text-sm font-black text-ink shadow-neo-sm transition hover:bg-brand-400 disabled:opacity-50"
          >
            {loading ? "登录中..." : "登录 / 自动注册领 10 积分"}
          </button>

          <p className="text-center text-[11px] text-ink-muted">
            未注册手机号验证通过后将自动创建账号并赠送 10 体验积分
          </p>
        </form>
      </div>
    </div>
  );
}
