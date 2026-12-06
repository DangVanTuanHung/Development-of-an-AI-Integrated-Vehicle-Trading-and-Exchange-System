import { Menu, User, X, ArrowUpRight, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@ebike/shared-code/hooks";
import { useViewingNotifications } from "../../hooks/useViewingNotifications";
import NotificationBell from "./NotificationBell";
import { useNavigationCounts } from "../../hooks/useNavigationCounts";

const navItems = [
  { to: "/compare-listings", label: "So sánh xe" },
  { to: "/sell", label: "Đăng tin" },
  { to: "/deals", label: "Giao dịch" },
  { to: "/exchanges", label: "Trao đổi xe" },
  { to: "/support", label: "Hỗ trợ" },
  { to: "/favorites", label: "Yêu thích" }
];

const adminRoles = new Set(["ADMIN"]);

const Header = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();
  const counts = useNavigationCounts(isAuthenticated, user?.id);
  const unreadViewings = counts["/viewings"] || 0;
  const unreadExchanges = counts["/exchanges"] || 0;
  const { latestViewing, dismissViewing, openViewing } = useViewingNotifications(
    isAuthenticated, user?.id, unreadViewings, unreadExchanges,
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const navCounts = { listings: counts["/my-listings"] || 0 };
  const isManager = user?.roles.includes("MANAGER");
  const canAccessAdmin = user?.roles.some((role) => adminRoles.has(role));
  const visibleNavItems = [
    ...navItems.filter((item) => isAuthenticated || item.to !== "/favorites"),
    ...(isAuthenticated ? [{ to: "/viewings", label: "Lịch xem xe", end: false }] : []),
    ...(isAuthenticated ? [{ to: "/messages", label: "Tin nhắn", end: false }] : []),
    ...(canAccessAdmin ? [{ to: "/admin", label: "Admin", end: false }] : []),
    ...(isAuthenticated ? [{ to: "/my-listings", label: "Tin của tôi", end: false }] : []),
    ...(isManager ? [{ to: "/manager", label: "Manager", end: false }] : [])
  ];

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const countForNavItem = (to: string) => counts[to] || 0;

  return (
    <header className="site-header fixed left-0 right-0 top-0 z-50 px-3 pt-3 sm:px-5">
      <nav className={`site-header__nav ${!isAuthenticated ? "site-header__nav--guest" : ""} mx-auto flex max-w-[1480px] items-center justify-between gap-2 px-4 py-3 sm:px-6 xl:px-4 xl:py-2`}>
        <div className="flex shrink-0 items-center">
          <NavLink to="/" className="brand-mark shrink-0 font-headline text-xl font-bold uppercase tracking-[-0.04em] text-foreground" aria-label="MOTIONX - Trang chủ">
            <span className="brand-mark__symbol">M</span>
            <span>MOTIONX</span>
          </NavLink>
        </div>

        <div className="site-header__actions order-3 flex shrink-0 items-center gap-3 xl:gap-1">
          <NotificationBell enabled={isAuthenticated} navigationUnread={counts["/notifications"] ?? 0} />
          <button type="button"
            onClick={() => { setMobileOpen(false); navigate("/products#vehicle-search"); }}
            className="header-icon-button" aria-label="Tìm kiếm xe" title="Tìm kiếm xe">
            <Search size={20} />
          </button>
          <div className="hidden items-center gap-4 lg:flex">
            <button
              onClick={() => navigate(isAuthenticated ? "/profile" : "/auth")}
              className="header-icon-button"
              aria-label="Tài khoản"
            >
              <User size={18} />
            </button>
          </div>
          <NavLink to={isAuthenticated ? "/store" : "/auth"} className="header-cta hidden text-sm sm:inline-flex">
            {isAuthenticated ? "Mua Ngay " : "Đăng nhập"}
            <ArrowUpRight size={16} />
          </NavLink>
          <button
            onClick={() => setMobileOpen((value) => !value)}
            className="header-icon-button xl:hidden"
            aria-label="Mở menu điều hướng"
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        <div className="site-header__links order-2 hidden min-w-0 flex-1 items-center justify-between xl:flex">
          <NavLink to="/" end className={({ isActive }) => `site-nav-link ${isActive ? "site-nav-link--active" : ""}`}>
            Trang chủ
          </NavLink>
          {visibleNavItems.map((item) => (
            <NavLink
              key={item.to}
              title={item.to === "/my-listings" ? `${navCounts.listings} tin cần theo dõi: nháp, chờ duyệt, từ chối hoặc đình chỉ` : undefined}
              to={item.to}
              end={"end" in item ? item.end : undefined}
              className={({ isActive }) => `site-nav-link ${isActive ? "site-nav-link--active" : ""}`}
            >
              <span className="relative inline-flex items-center gap-1.5">
                {item.label}
                {countForNavItem(item.to) > 0 && <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#ef3f7f] px-1 text-[10px] font-bold leading-[18px] text-white">
                  {countForNavItem(item.to) > 99 ? "99+" : countForNavItem(item.to)}
                </span>}
              </span>
            </NavLink>
          ))}
        </div>
      </nav>

      {mobileOpen && (
        <div className="site-mobile-menu mx-auto mt-2 max-h-[calc(100dvh-100px)] max-w-[1480px] overflow-y-auto px-4 py-4 xl:hidden">
          <div className="flex flex-col gap-1">
            <NavLink
              to="/"
              end
              className="site-mobile-link"
            >
              Trang chủ
            </NavLink>
            {visibleNavItems.map((item) => (
              <NavLink
                key={item.to}
                title={item.to === "/my-listings" ? `${navCounts.listings} tin cần theo dõi: nháp, chờ duyệt, từ chối hoặc đình chỉ` : undefined}
                to={item.to}
                end={"end" in item ? item.end : undefined}
                className="site-mobile-link"
              >
                <span className="flex items-center justify-between gap-3">
                  {item.label}
                  {countForNavItem(item.to) > 0 ? (
                    <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#ef3f7f] px-1.5 text-[11px] font-bold leading-5 text-white">
                      {countForNavItem(item.to) > 99 ? "99+" : countForNavItem(item.to)}
                    </span>
                  ) : null}
                </span>
              </NavLink>
            ))}
            <NavLink to={isAuthenticated ? "/store" : "/auth"} className="btn-primary mt-3 w-full">
              {isAuthenticated ? "Mua Ngay " : "Đăng nhập"}
            </NavLink>
          </div>
        </div>
      )}
      {latestViewing && <aside role="status" aria-live="polite" className="pointer-events-auto fixed bottom-5 left-4 right-4 z-50 rounded-2xl border border-violet-200 bg-white p-5 text-slate-900 shadow-xl sm:left-auto sm:right-6 sm:w-96">
        <button type="button" aria-label="Đóng thông báo lịch xem xe" onClick={dismissViewing} className="absolute right-3 top-3 rounded-full p-1 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
        <p className="pr-7 text-sm font-bold text-violet-700">Lịch xem xe · {unreadViewings} thông báo chưa đọc</p>
        <strong className="mt-2 block text-base">{latestViewing.title}</strong>
        <p className="mt-2 text-sm leading-6 text-slate-600">{latestViewing.message}</p>
        <button type="button" onClick={() => void openViewing(latestViewing)} className="mt-4 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-700">Xem yêu cầu lịch hẹn →</button>
      </aside>}
    </header>
  );
};

export default Header;
