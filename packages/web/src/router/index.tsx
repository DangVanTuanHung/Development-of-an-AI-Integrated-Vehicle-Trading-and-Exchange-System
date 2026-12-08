import AdminVehicleCatalogPage from "../pages/admin/AdminVehicleCatalogPage";
import MarketplaceOperationsPage from "../pages/manager/MarketplaceOperationsPage";
import MarketplaceReportsPage from "../pages/manager/MarketplaceReportsPage";
import { createBrowserRouter, Navigate } from "react-router-dom";

// Layouts
import AdminLayout from "../layouts/AdminLayout";
import CustomerLayout from "../layouts/CustomerLayout";
import ManagerLayout from "../layouts/ManagerLayout";
import Layout from "../components/common/Layout";

// Pages
import AdminDashboardPage from "../pages/admin/AdminDashboardPremiumPage";
import AdminAccountsAccessPage from "../pages/admin/AdminAccountsAccessPage";
import ChatbotPage from "../pages/ChatbotPage";
import CheckoutPage from "../pages/CheckoutPage";
import FavoritesPage from "../pages/UnifiedFavoritesPage";
import LoginPage from "../pages/LoginPageApi";
import NotFoundPage from "../pages/NotFoundPage";
import OrderSuccessPage from "../pages/OrderSuccessPage";
import PaymentReturnPage from "../pages/PaymentReturnPage";
import ProductDetailPage from "../pages/ProductDetailPage";
import ProductsPage from "../pages/ProductsPage";
import CompareProductsPage from "../pages/CompareProductsPage";
import CompareListingsPage from "../pages/CompareListingsPage";
import MarketplaceAppointmentsPage from "../pages/MarketplaceAppointmentsPage";
import VehicleViewingsPage from "../pages/VehicleViewingsPage";
import VehicleExchangePage from "../pages/VehicleExchangePage";
import SignupPage from "../pages/SignupPage";
import SupportPage from "../pages/SupportPagePremium";
import SupportConsolePage from "../pages/SupportConsolePage";
import InformationPage from "../pages/InformationPage";
import MarketplaceBrowsePage from "../pages/MarketplaceBrowsePage";
import MarketplaceListingDetailPage from "../pages/MarketplaceListingDetailPage";
import MarketplaceSellerProfilePage from "../pages/MarketplaceSellerProfilePage";
import MarketplaceMyReportsPage from "../pages/MarketplaceMyReportsPage";
import PostListingPage from "../pages/GuidedPostListingPage";
import MarketplaceDealsPage from "../pages/MarketplaceDealsPage";
import MarketplaceMessagesPage from "../pages/MarketplaceMessagesPage";
import CustomerNotificationsPage from "../pages/customer/CustomerNotificationsPage";
import CustomerProfilePage from "../pages/customer/CustomerProfilePage";
import ManagerProductsPage from "../pages/manager/ManagerProductsPage";
import MyListingsDashboard from "../pages/manager/MyListingsDashboard";

const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    errorElement: <NotFoundPage />,
    children: [
      // Guest
      { index: true, element: <MarketplaceBrowsePage /> },
      { path: "auth", element: <LoginPage /> },
      { path: "signup", element: <SignupPage /> },
      { path: "products", element: <MarketplaceBrowsePage /> },
      { path: "models", element: <MarketplaceBrowsePage /> },
      { path: "store", element: <ProductsPage /> },
      { path: "listing/:id", element: <MarketplaceListingDetailPage /> },
      { path: "my-reports", element: <MarketplaceMyReportsPage /> },
      { path: "marketplace-account", element: <Navigate to="/my-reports" replace /> },
      { path: "seller/:sellerId", element: <MarketplaceSellerProfilePage /> },
      { path: "sell", element: <PostListingPage /> },
      { path: "sell/:id/edit", element: <PostListingPage /> },
      { path: "my-listings", element: <div className="mx-auto max-w-7xl px-4 pb-20 pt-28 sm:px-6"><MyListingsDashboard /></div> },
      { path: "deals", element: <MarketplaceDealsPage /> },
      { path: "deals/:transactionId", element: <MarketplaceDealsPage /> },
      { path: "messages", element: <MarketplaceMessagesPage /> },
      { path: "product/:id", element: <ProductDetailPage /> },
      { path: "models/:id", element: <ProductDetailPage /> },
      { path: "favorites", element: <FavoritesPage /> },
      { path: "checkout", element: <CheckoutPage /> },
      { path: "checkout/success", element: <OrderSuccessPage /> },
      { path: "payment/return", element: <PaymentReturnPage /> },
      { path: "support", element: <SupportPage /> },
      { path: "info/:slug", element: <InformationPage /> },
      { path: "compare", element: <CompareProductsPage /> },
      { path: "compare-listings", element: <CompareListingsPage /> },
      { path: "viewings", element: <VehicleViewingsPage /> },
      { path: "appointments", element: <MarketplaceAppointmentsPage /> },
      { path: "exchanges", element: <VehicleExchangePage /> },
      {
        element: <CustomerLayout />,
        children: [
          { path: "profile", element: <CustomerProfilePage /> },
          { path: "notifications", element: <CustomerNotificationsPage /> }
        ]
      },
      { path: "customer", element: <Navigate to="/profile" replace /> },
      { path: "customer/profile", element: <Navigate to="/profile" replace /> },
      { path: "customer/notifications", element: <Navigate to="/notifications" replace /> },
      { path: "customer/orders", element: <Navigate to="/deals" replace /> },
      { path: "customer/orders/:id", element: <Navigate to="/deals" replace /> },
      { path: "customer/payments", element: <Navigate to="/deals" replace /> },
      { path: "chatbot", element: <ChatbotPage /> }
    ]
  },
  {
    path: "/admin",
    errorElement: <NotFoundPage />,
    element: <AdminLayout />,
    children: [
      { path: "listings", element: <MarketplaceOperationsPage view="listings" /> },
      { path: "transactions", element: <MarketplaceOperationsPage view="transactions" /> },
      { path: "reports", element: <MarketplaceReportsPage /> },

      { index: true, element: <AdminDashboardPage /> },
      { path: "pricing", element: <Navigate to="/admin" replace /> },
      { path: "catalog", element: <AdminVehicleCatalogPage /> },
      { path: "accounts", element: <AdminAccountsAccessPage /> },
      { path: "products", element: <Navigate to="/admin/listings" replace /> },
      
      { path: "users", element: <Navigate to="/admin/accounts" replace /> },
      { path: "support", element: <SupportConsolePage /> }
    ]
  },
  {
    path: "/manager",
    element: <ManagerLayout />,
    children: [
      { path: "listings", element: <MarketplaceOperationsPage view="listings" /> },
      { path: "transactions", element: <MarketplaceOperationsPage view="transactions" /> },

      { index: true, element: <MarketplaceOperationsPage /> },
      { path: "orders", element: <Navigate to="/manager/transactions" replace /> },
      { path: "orders/:id", element: <Navigate to="/manager/transactions" replace /> },
      { path: "payments", element: <Navigate to="/manager/transactions" replace /> },
      
      
      { path: "products", element: <ManagerProductsPage /> },
      { path: "products/new", element: <PostListingPage management /> },
      { path: "products/:id/edit", element: <PostListingPage management /> },
      { path: "reports", element: <MarketplaceReportsPage /> },
      { path: "support", element: <SupportConsolePage /> }
    ]
  },
  {
    path: "*",
    element: <NotFoundPage />
  }
]);

export default router;
