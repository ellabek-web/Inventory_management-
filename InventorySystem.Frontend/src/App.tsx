import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import './theme.css'
import AppLayout from './components/AppLayout'
import { useAuth } from './auth'
import DashboardPage from './pages/DashboardPage'
import LoginPage from './pages/LoginPage'
import ProductsPage from './pages/ProductsPage'
import PurchasesPage from './pages/PurchasesPage'
import ReportsPage from './pages/ReportsPage'
import SalesPage from './pages/SalesPage'
import StockPage from './pages/StockPage'
import UsersPage from './pages/UsersPage'
import WarehousesPage from './pages/WarehousesPage'
import ContactsPage from './pages/ContactsPage'

function ProtectedRoutes() {
  const { user, loading } = useAuth()

  if (loading) {
    return <div className="fullscreen-loading"><span className="spinner" /> Restoring your session…</div>
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="warehouses" element={<WarehousesPage />} />
        <Route path="suppliers" element={<ContactsPage kind="suppliers" />} />
        <Route path="customers" element={<ContactsPage kind="customers" />} />
        <Route path="purchases" element={<PurchasesPage />} />
        <Route path="sales" element={<SalesPage />} />
        <Route path="stock" element={<StockPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="users" element={<UsersPage />} />
      </Route>
    </Routes>
  )
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/*" element={<ProtectedRoutes />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
