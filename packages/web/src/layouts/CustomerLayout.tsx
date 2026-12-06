import { useAuth } from "@ebike/shared-code/hooks";
import { Navigate, Outlet, useLocation } from "react-router-dom";

// Authentication only. The retired store-account hero and order/payment tabs are removed.
const CustomerLayout = () => {
  const { isAuthenticated, isBootstrapping } = useAuth();
  const location = useLocation();
  if (isBootstrapping) return <div className="grid min-h-[60vh] place-items-center pt-28 text-sm text-slate-500">Đang kiểm tra phiên đăng nhập...</div>;
  if (!isAuthenticated) return <Navigate to="/auth" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
};
export default CustomerLayout;
