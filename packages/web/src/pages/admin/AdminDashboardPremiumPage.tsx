import { useEffect, useState } from "react";
import { Activity, Headphones, LockKeyhole, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { adminAPI, supportAPI } from "@ebike/shared-code/api";
import type { AdminOverview, SupportTicket } from "@ebike/shared-code/types";
import VehicleThumbnail from "../../components/VehicleThumbnail";

export default function AdminDashboardPremiumPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      setLoading(true);
      const [overview, supportTickets] = await Promise.all([
        adminAPI.getOverview(),
        supportAPI.adminList("admin")
      ]);
      setData(overview);
      setTickets(supportTickets);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể tải dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const pendingTickets = tickets.filter((ticket) => !["RESOLVED", "CLOSED"].includes(ticket.status));
  const stats = [
    { label: "Tổng tài khoản", value: data?.totalAccounts ?? 0, icon: Users, color: "bg-blue-50 text-blue-700", to: "/admin/accounts" },
    { label: "Quản trị viên", value: data?.adminAccounts ?? 0, icon: ShieldCheck, color: "bg-violet-50 text-violet-700", to: "/admin/accounts?role=ADMIN" },
    { label: "Tài khoản khóa", value: data?.lockedAccounts ?? 0, icon: LockKeyhole, color: "bg-red-50 text-red-700", to: "/admin/accounts?status=LOCKED" },
    { label: "Ticket cần xử lý", value: pendingTickets.length, icon: Activity, color: "bg-amber-50 text-amber-700", to: "/admin/support?status=active" }
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.2em] text-blue-700">System control center</p>
          <h1 className="mt-2 text-3xl font-bold">Tổng quan quản trị</h1>
          <p className="mt-1 text-sm text-slate-500">Tài khoản, yêu cầu hỗ trợ và nhật ký hoạt động theo thời gian thực.</p>
        </div>
        <button onClick={() => void load()} className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-bold">
          <RefreshCw size={16} /> Làm mới
        </button>
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, color, to }) => (
          <Link key={label} to={to} className="rounded-xl border bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600" aria-label={`${label}: ${value}. Mở danh sách`}>
            <div className={"inline-flex rounded-lg p-2 " + color}><Icon size={20} /></div>
            <p className="mt-5 text-xs font-bold uppercase text-slate-400">{label}</p>
            <p className="mt-1 text-3xl font-black">{loading ? "—" : value}</p>
          </Link>
        ))}
      </section>
      <section className="grid gap-6 lg:grid-cols-2">
        <article className="rounded-xl border bg-white p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Yêu cầu hỗ trợ cần xử lý</h2>
              <p className="text-sm text-slate-500">{pendingTickets.length} yêu cầu đang chờ</p>
            </div>
            <Headphones className="text-blue-700" />
          </div>
          <div className="mt-5 space-y-3">
            {pendingTickets.slice(0, 4).map((ticket) => (
              <Link key={ticket.id} to={`/admin/support?ticket=${ticket.id}`} className="block rounded-lg bg-slate-50 p-4 transition hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
                <div className="flex items-start justify-between gap-3">
                  {ticket.listingPublicId && <VehicleThumbnail url={ticket.listingImageUrl} alt={ticket.listingTitle ?? "Xe liên quan"} className="h-16 w-20" />}
                  <div>
                    <p className="font-semibold">{ticket.subject}</p>
                    <p className="mt-1 text-xs text-slate-500">{ticket.ticketCode} · {ticket.requesterName}</p>
                    {ticket.listingTitle && <p className="mt-1 text-xs text-violet-700">Xe: {ticket.listingTitle}</p>}
                  </div>
                  <span className="text-xs font-semibold text-blue-700">{ticket.status}</span>
                </div>
              </Link>
            ))}
            {!loading && pendingTickets.length === 0 && (
              <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Không có yêu cầu cần xử lý.</p>
            )}
          </div>
          <Link to="/admin/support" className="mt-5 inline-block text-sm font-bold text-blue-700">
            Xem yêu cầu hỗ trợ →
          </Link>
        </article>
        <article className="rounded-xl border bg-white p-6">
          <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-bold">Nhật ký hoạt động gần đây</h2><Link to="/admin/accounts?tab=audit" className="text-sm font-bold text-blue-700">Xem tất cả →</Link></div>
          <div className="mt-5 space-y-3">
            {data?.auditLogs.slice(0, 6).map((entry) => (
              <div key={entry.id} className="border-l-2 border-blue-200 pl-4">
                <p className="text-sm"><b>{entry.actor}</b> {entry.action}</p>
                <p className="mt-1 text-xs text-slate-400">{entry.target} · {new Date(entry.createdAt).toLocaleString("vi-VN")}</p>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
