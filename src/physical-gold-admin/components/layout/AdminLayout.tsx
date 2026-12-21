import React, { lazy, Suspense, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import Sidebar from './Sidebar';
import Header from './Header';
import { isAdminLoggedIn } from '../../services/adminService';

const Dashboard = lazy(() => import('../../pages/Dashboard'));
const Orders = lazy(() => import('../../pages/Orders'));
const ActiveOrders = lazy(() => import('../../pages/ActiveOrders'));
const AllOrders = lazy(() => import('../../pages/AllOrders'));
const AssignedOrders = lazy(() => import('../../pages/AssignedOrders'));
const CatalogUpload = lazy(() => import('../../pages/CatalogUpload'));
const Products = lazy(() => import('../../pages/Products'));
const Settings = lazy(() => import('../../pages/Settings'));
const Users = lazy(() => import('../../pages/Users'));
const Helpdesk = lazy(() => import('../../pages/Helpdesk'));
const DeliveryTeam = lazy(() => import('../../pages/DeliveryTeam'));
const DeliveryBoyOrders = lazy(() => import('../../pages/DeliveryBoyOrders'));
const Reviews = lazy(() => import('../../pages/Reviews'));
const DeliveryPricing = lazy(() => import('../../pages/DeliveryPricing'));
const MetalFees = lazy(() => import('../../pages/MetalFees'));
const HandlingFee = lazy(() => import('../../pages/HandlingFee'));
const Coupons = lazy(() => import('../../pages/Coupons'));
const UsersAppliedCoupons = lazy(() => import('../../pages/UsersAppliedCoupons'));
const WalletUtrVerification = lazy(() => import('../../pages/WalletUtrVerification'));

const AdminLayout: React.FC = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  if (!isAdminLoggedIn()) {
    return <Navigate to="/admin/login" replace />;
  }

  return (
    <div className="admin-portal min-h-screen bg-[#FCFBF8] font-sans text-slate-900">
      <Toaster position="top-right" richColors closeButton />
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      <div className="flex min-h-screen flex-col transition-all duration-300 lg:pl-64">
        <Header onMenuClick={() => setIsSidebarOpen(true)} />

        <main className="flex-1 overflow-x-hidden px-3 py-4 sm:px-4 md:px-5 lg:px-6 lg:py-6">
          <div className="mx-auto w-full max-w-[1600px]">
            <Suspense fallback={null}>
              <Routes>
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="orders" element={<Orders />} />
                <Route path="active-orders" element={<ActiveOrders />} />
                <Route path="assigned-orders" element={<AssignedOrders />} />
                <Route path="all-orders" element={<AllOrders />} />
                <Route path="catalog-upload" element={<CatalogUpload />} />
                <Route path="products" element={<Products />} />
                <Route path="settings" element={<Settings />} />
                <Route path="users" element={<Users />} />
                <Route path="helpdesk" element={<Helpdesk />} />
                <Route path="delivery" element={<DeliveryTeam />} />
                <Route path="delivery/:boyId/orders" element={<DeliveryBoyOrders />} />
                <Route path="delivery-pricing" element={<DeliveryPricing />} />
                <Route path="metal-fees" element={<MetalFees />} />
                <Route path="handling-fee" element={<HandlingFee />} />
                <Route path="reviews" element={<Reviews />} />
                <Route path="wallet-utr" element={<WalletUtrVerification />} />
                <Route path="coupons" element={<Coupons />} />
                <Route path="coupons/:couponId/users" element={<UsersAppliedCoupons />} />
                <Route path="/" element={<Navigate to="dashboard" replace />} />
              </Routes>
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
