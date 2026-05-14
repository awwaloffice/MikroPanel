import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import useAuthStore from "./store/authStore";
import api from "./services/api";
import { connectSocket } from "./services/socket";
import useAutoLogout from "./hooks/useAutoLogout";

// Pages
import LoginPage from "./pages/LoginPage";
import RouterListPage from "./pages/RouterListPage";
import DashboardPage from "./pages/DashboardPage";
import InterfacesPage from "./pages/InterfacesPage";
import PPPPage from "./pages/PPPPage";
import FirewallPage from "./pages/FirewallPage";
import DHCPPage from "./pages/DHCPPage";
import PoolsPage from "./pages/PoolsPage";
import LogsPage from "./pages/LogsPage";
import ToolsPage from "./pages/ToolsPage";
import UsersPage from "./pages/UsersPage";
import SettingsPage from "./pages/SettingsPage";
import NotFoundPage from "./pages/NotFoundPage";

// Layout
import AppLayout from "./components/common/AppLayout";

function PrivateRoute({ children }) {
  const { isAuthenticated } = useAuthStore();

  return isAuthenticated ? children : <Navigate to="/login" replace />;
}

function RouterRoute({ children }) {
  return (
    <PrivateRoute>
      <AppLayout>{children}</AppLayout>
    </PrivateRoute>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/"
        element={
          <PrivateRoute>
            <Navigate to="/routers" replace />
          </PrivateRoute>
        }
      />

      {/* Router list no sidebar */}
      <Route
        path="/routers"
        element={
          <PrivateRoute>
            <RouterListPage />
          </PrivateRoute>
        }
      />

      {/* Per-router pages with sidebar */}
      <Route path="/routers/:routerId">
        <Route
          path="dashboard"
          element={
            <RouterRoute>
              <DashboardPage />
            </RouterRoute>
          }
        />

        <Route
          path="interfaces"
          element={
            <RouterRoute>
              <InterfacesPage />
            </RouterRoute>
          }
        />

        <Route
          path="ppp"
          element={
            <RouterRoute>
              <PPPPage />
            </RouterRoute>
          }
        />

        <Route
          path="firewall"
          element={
            <RouterRoute>
              <FirewallPage />
            </RouterRoute>
          }
        />

        <Route
          path="dhcp"
          element={
            <RouterRoute>
              <DHCPPage />
            </RouterRoute>
          }
        />

        <Route
          path="pools"
          element={
            <RouterRoute>
              <PoolsPage />
            </RouterRoute>
          }
        />

        <Route
          path="logs"
          element={
            <RouterRoute>
              <LogsPage />
            </RouterRoute>
          }
        />

        <Route
          path="tools"
          element={
            <RouterRoute>
              <ToolsPage />
            </RouterRoute>
          }
        />
        <Route
  path="users"
  element={
    <RouterRoute>
      <UsersPage />
    </RouterRoute>
  }
/>
        <Route
          path="settings"
          element={
            <RouterRoute>
              <SettingsPage />
            </RouterRoute>
          }
        />
      </Route>

      {/* Admin pages */}
      

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  useAutoLogout(30);
  const { accessToken, isAuthenticated } = useAuthStore();

  useEffect(() => {
    if (accessToken) {
      api.defaults.headers.common.Authorization = `Bearer ${accessToken}`;
    }
  }, [accessToken]);

  useEffect(() => {
    if (isAuthenticated && accessToken) {
      connectSocket(accessToken);
    }
  }, [isAuthenticated, accessToken]);

  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: "#1e293b",
            color: "#f1f5f9",
            border: "1px solid #334155",
          },
          success: {
            iconTheme: {
              primary: "#10b981",
              secondary: "#f1f5f9",
            },
          },
          error: {
            iconTheme: {
              primary: "#ef4444",
              secondary: "#f1f5f9",
            },
          },
        }}
      />

      <AppRoutes />
    </BrowserRouter>
  );
}
