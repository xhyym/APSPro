import { Coins, Gift, Receipt, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { CreditLedgerItem, CreditPackage, User } from "../types";

interface PricingModalProps {
  open: boolean;
  user: User | null;
  onClose: () => void;
  onRefreshUser: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function PricingModal({ open, user, onClose, onRefreshUser, onToast }: PricingModalProps) {
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [ledger, setLedger] = useState<CreditLedgerItem[]>([]);
  const [tab, setTab] = useState<"buy" | "ledger">("buy");
  const [code, setCode] = useState("");
  const [orderHint, setOrderHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    api.getPackages().then(setPackages).catch(() => {});
    if (user) {
      api.getLedger().then(setLedger).catch(() => {});
    }
  }, [open, user]);

  if (!open) return null;

  const handleBuy = async (pkg: CreditPackage) => {
    setBusy(true);
    try {
      const order = await api.createOrder(pkg.code);
      setOrderHint(`订单 ${order.id.slice(0, 8)} 已创建（¥${pkg.price_yuan} / ${pkg.credits} 积分）。${order.pay_hint}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "创建订单失败");
    } finally {
      setBusy(false);
    }
  };

  const handleRedeem = async () => {
    if (!code.trim()) return;
    setBusy(true);
    try {
      const res = await api.redeemCode(code.trim());
      onToast(`兑换成功！到账 +${res.credits_added} 积分，当前余额 ${res.balance}`);
      setCode("");
      await onRefreshUser();
      const latest = await api.getLedger();
      setLedger(latest);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "兑换失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
            <Coins className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-xl font-extrabold text-slate-900">积分中心</h3>
            <p className="text-sm text-slate-500">
              当前余额：<strong className="text-brand-600">{user?.credits ?? 0}</strong> 积分（AI 作图失败自动退还）
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-5 flex gap-2 border-b border-slate-100 pb-3">
          <button
            type="button"
            onClick={() => setTab("buy")}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${
              tab === "buy" ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            积分充值 / 兑换码
          </button>
          <button
            type="button"
            onClick={() => setTab("ledger")}
            className={`inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-sm font-bold transition ${
              tab === "ledger" ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-100"
            }`}
          >
            <Receipt className="h-3.5 w-3.5" />
            积分流水
          </button>
        </div>

        {tab === "buy" ? (
          <div className="mt-5 space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              {packages.map((pkg) => (
                <div
                  key={pkg.code}
                  className={`relative flex flex-col justify-between rounded-2xl border p-4 ${
                    pkg.tag === "最受欢迎"
                      ? "border-brand-500 bg-brand-50/40 ring-2 ring-brand-100"
                      : "border-slate-200 bg-white"
                  }`}
                >
                  {pkg.tag && (
                    <span className="absolute -top-2.5 right-3 rounded-full bg-brand-500 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {pkg.tag}
                    </span>
                  )}
                  <div>
                    <div className="text-sm font-bold text-slate-800">{pkg.name}</div>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="text-2xl font-black text-slate-900">¥{pkg.price_yuan}</span>
                      <span className="text-xs font-semibold text-amber-600">/ {pkg.credits} 积分</span>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">{pkg.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleBuy(pkg)}
                    className="mt-4 w-full rounded-xl bg-slate-900 py-2 text-xs font-bold text-white transition hover:bg-brand-500 disabled:opacity-50"
                  >
                    立即购买
                  </button>
                </div>
              ))}
            </div>

            {orderHint && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
                {orderHint}
              </div>
            )}

            {/* Redeem code */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                <Gift className="h-4 w-4 text-brand-500" />
                卡密 / 兑换码充值
              </div>
              <p className="mt-1 text-xs text-slate-500">
                支持第三方店铺购买的积分兑换码（体验可用内置测试码：<code className="font-bold text-brand-600">WELCOME20</code>）
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="输入兑换码，如 WELCOME20"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm uppercase outline-none focus:border-brand-500"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRedeem}
                  className="rounded-xl bg-brand-500 px-5 py-2 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-50"
                >
                  立即兑换
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {ledger.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">暂无积分记录</div>
            ) : (
              ledger.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <div className="font-semibold text-slate-800">{item.note || item.reason}</div>
                    <div className="text-xs text-slate-400">
                      {new Date(item.created_at).toLocaleString("zh-CN")}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`font-extrabold ${item.delta >= 0 ? "text-emerald-600" : "text-slate-900"}`}>
                      {item.delta >= 0 ? `+${item.delta}` : item.delta}
                    </div>
                    <div className="text-xs text-slate-400">余额 {item.balance_after}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
