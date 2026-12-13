import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ShoeCartProvider } from './context/ShoeCartContext';
import { ClothingCartProvider } from './context/ClothingCartContext';

import MainLayout from './layouts/MainLayout';
import ShoesDashboardLayout from './layouts/ShoesDashboardLayout';
import ClothingDashboardLayout from './layouts/ClothingDashboardLayout';

import Home from './pages/Home';
import LoginPage from './pages/LoginPage';
const SignUpPage = lazy(() => import('./pages/SignUpPage'));
const RegisterShopPage = lazy(() => import('./pages/RegisterShopPage'));
import NotFound from './pages/NotFound';
const ChangePasswordPage = lazy(() => import('./pages/ChangePasswordPage'));
const UsersPage = lazy(() => import('./pages/shared/UsersPage'));
import RequirePermission from './components/RequirePermission';

const AdminDashboard = lazy(() => import('./pages/shoes/AdminDashboard'));
const POS = lazy(() => import('./pages/shoes/POS'));
const Products = lazy(() => import('./pages/shoes/Products'));
const AddEditProduct = lazy(() => import('./pages/shoes/AddEditProduct'));
const Inventory = lazy(() => import('./pages/shoes/Inventory'));
const SalesHistory = lazy(() => import('./pages/shoes/SalesHistory'));
const Reports = lazy(() => import('./pages/shoes/Reports'));

const ClothingDashboard = lazy(() => import('./pages/clothes/ClothingDashboard'));
const ClothingPOS = lazy(() => import('./pages/clothes/ClothingPOS'));
const ClothingProducts = lazy(() => import('./pages/clothes/ClothingProducts'));
const ClothingInventory = lazy(() => import('./pages/clothes/ClothingInventory'));
const ClothingSalesHistory = lazy(() => import('./pages/clothes/ClothingSalesHistory'));
const ClothingReports = lazy(() => import('./pages/clothes/ClothingReports'));
const StaffManager = lazy(() => import('./pages/shared/StaffManager'));
const SuppliersPage = lazy(() => import('./pages/shared/SuppliersPage'));
const FinancePage = lazy(() => import('./pages/shared/FinancePage'));
const OnlineOrdersPage = lazy(() => import('./pages/shared/OnlineOrdersPage'));
const AiInventoryPage = lazy(() => import('./pages/shared/AiInventoryPage'));

export default function App() {
  return (
    <AuthProvider>
      <ShoeCartProvider>
        <ClothingCartProvider>
          {/* Each page is its own JS chunk, loaded when first opened (smaller first download). */}
          <Suspense fallback={<div className="p-10 text-center text-sm text-slate-400">Loading…</div>}>
          <Routes>
            {/* Pages using the default MainLayout */}
            <Route element={<MainLayout />}>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignUpPage />} />
              <Route path="/register-shop" element={<RegisterShopPage />} />
              <Route path="/change-password" element={<ChangePasswordPage />} />
            </Route>

            {/* Shoe store dashboard (DashboardLayout) */}
            <Route path="/dashboard" element={<ShoesDashboardLayout />}>
              <Route index element={<RequirePermission perm="reports.view"><AdminDashboard /></RequirePermission>} />
              <Route path="pos" element={<RequirePermission perm="sales.create"><POS /></RequirePermission>} />
              <Route path="products" element={<RequirePermission perm="products.view"><Products /></RequirePermission>} />
              <Route path="products/add" element={<RequirePermission perm="products.create"><AddEditProduct /></RequirePermission>} />
              <Route path="products/edit/:id" element={<RequirePermission perm="products.edit"><AddEditProduct /></RequirePermission>} />
              <Route path="inventory" element={<RequirePermission perm="products.view"><Inventory /></RequirePermission>} />
              <Route path="ai-forecast" element={<RequirePermission anyOf={['reports.view', 'stock.adjust']}><AiInventoryPage vertical="shoes" /></RequirePermission>} />
              <Route path="sales" element={<RequirePermission perm="sales.view"><SalesHistory /></RequirePermission>} />
              <Route path="reports" element={<RequirePermission perm="reports.view"><Reports /></RequirePermission>} />
              <Route path="salesmen" element={<RequirePermission perm="staff.view"><StaffManager vertical="shoes" /></RequirePermission>} />
              <Route path="suppliers" element={<RequirePermission perm="suppliers.view"><SuppliersPage vertical="shoes" /></RequirePermission>} />
              <Route path="users" element={<RequirePermission perm="users.manage"><UsersPage /></RequirePermission>} />
              <Route path="finance" element={<RequirePermission perm="finance.view"><FinancePage vertical="shoes" /></RequirePermission>} />
              <Route path="online-orders" element={<RequirePermission perm="sales.view"><OnlineOrdersPage /></RequirePermission>} />
            </Route>

            {/* Clothing store dashboard (ClothingDashboardLayout) */}
            <Route element={<ClothingDashboardLayout />}>
              <Route path="/dashboard/clothes" element={<RequirePermission perm="reports.view"><ClothingDashboard /></RequirePermission>} />
              <Route path="/clothes/pos" element={<RequirePermission perm="sales.create"><ClothingPOS /></RequirePermission>} />
              <Route path="/clothes/products" element={<RequirePermission perm="products.view"><ClothingProducts /></RequirePermission>} />
              <Route path="/clothes/inventory" element={<RequirePermission perm="products.view"><ClothingInventory /></RequirePermission>} />
              <Route path="/clothes/ai-forecast" element={<RequirePermission anyOf={['reports.view', 'stock.adjust']}><AiInventoryPage vertical="clothes" /></RequirePermission>} />
              <Route path="/clothes/sales" element={<RequirePermission perm="sales.view"><ClothingSalesHistory /></RequirePermission>} />
              <Route path="/clothes/reports" element={<RequirePermission perm="reports.view"><ClothingReports /></RequirePermission>} />
              <Route path="/clothes/staff" element={<RequirePermission perm="staff.view"><StaffManager vertical="clothes" /></RequirePermission>} />
              <Route path="/clothes/suppliers" element={<RequirePermission perm="suppliers.view"><SuppliersPage vertical="clothes" /></RequirePermission>} />
              <Route path="/clothes/users" element={<RequirePermission perm="users.manage"><UsersPage /></RequirePermission>} />
              <Route path="/clothes/finance" element={<RequirePermission perm="finance.view"><FinancePage vertical="clothes" /></RequirePermission>} />
              <Route path="/clothes/online-orders" element={<RequirePermission perm="sales.view"><OnlineOrdersPage /></RequirePermission>} />
            </Route>

            {/* Anything else → 404 */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </ClothingCartProvider>
      </ShoeCartProvider>
    </AuthProvider>
  );
}
