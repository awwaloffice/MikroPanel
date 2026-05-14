import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Settings, Save, Power, Shield, Key } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import useAuthStore from '../store/authStore';

export default function SettingsPage() {
  const { routerId } = useParams();
  const { user } = useAuthStore();

  const [router, setRouter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rebooting, setRebooting] = useState(false);
  const [confirmReboot, setConfirmReboot] = useState(false);

  const [form, setForm] = useState({});
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [changingPw, setChangingPw] = useState(false);

  const requestRef = useRef(0);

  const canManageRouter =
    user?.role === 'superadmin' || user?.role === 'admin';

  const canChangePassword = user?.role !== 'readonly';

  useEffect(() => {
    if (!routerId) {
      setLoading(false);
      return;
    }

    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    const cacheKey = `router-settings:${routerId}`;
    const cached = sessionStorage.getItem(cacheKey);

    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        setRouter(parsed);
        setForm({
          name: parsed.name || '',
          ip_address: parsed.ip_address || '',
          api_port: parsed.api_port || 8728,
          api_username: parsed.api_username || '',
          description: parsed.description || '',
          group_tag: parsed.group_tag || '',
          is_active: parsed.is_active,
        });
        setLoading(false);
      } catch {
        sessionStorage.removeItem(cacheKey);
      }
    } else {
      setLoading(true);
    }

    let cancelled = false;

    async function loadRouterSettings() {
      try {
        const res = await api.get(`/routers/${routerId}`);

        if (cancelled || requestRef.current !== requestId) return;

        const data = res.data || {};
        setRouter(data);
        setForm({
          name: data.name || '',
          ip_address: data.ip_address || '',
          api_port: data.api_port || 8728,
          api_username: data.api_username || '',
          description: data.description || '',
          group_tag: data.group_tag || '',
          is_active: data.is_active,
        });

        sessionStorage.setItem(cacheKey, JSON.stringify(data));
      } catch (err) {
        if (cancelled || requestRef.current !== requestId) return;

        const message =
          err.response?.data?.error ||
          err.response?.data?.message ||
          'Failed to load router settings';

        toast.error(message);
      } finally {
        if (!cancelled && requestRef.current === requestId) {
          setLoading(false);
        }
      }
    }

    loadRouterSettings();

    return () => {
      cancelled = true;
    };
  }, [routerId]);

  const saveRouter = async (e) => {
    e.preventDefault();

    if (!canManageRouter) {
      return toast.error('You do not have permission to edit router settings');
    }

    setSaving(true);

    try {
      const payload = { ...form };

      if (!payload.api_password) {
        delete payload.api_password;
      }

      await api.put(`/routers/${routerId}`, payload);

      const updated = {
        ...(router || {}),
        ...payload,
      };

      setRouter(updated);
      sessionStorage.setItem(
        `router-settings:${routerId}`,
        JSON.stringify(updated),
      );

      toast.success('Settings saved');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const reboot = async () => {
    if (!canManageRouter) {
      return toast.error('You do not have permission to reboot router');
    }

    setRebooting(true);

    try {
      await api.post(`/routers/${routerId}/reboot`);
      toast.success('Router is rebooting...');
      setConfirmReboot(false);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Reboot failed');
    } finally {
      setRebooting(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();

    if (!canChangePassword) {
      return toast.error('Read-only users cannot change password');
    }

    if (pwForm.newPassword !== pwForm.confirmPassword) {
      return toast.error('Passwords do not match');
    }

    setChangingPw(true);

    try {
      await api.put('/auth/change-password', {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });

      toast.success('Password changed. Please log in again.');
      setPwForm({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to change password');
    } finally {
      setChangingPw(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-500">
        Loading settings...
      </div>
    );
  }

  return (
  <div className="animate-fade-in w-full max-w-4xl mx-auto">
      <div className="mb-6">
        <h1 className="page-title flex items-center gap-2">
          <Settings className="w-5 h-5 text-blue-400" />
          Settings
        </h1>
        <p className="page-subtitle">
          Router configuration and account settings
        </p>
      </div>

      {/* Router Settings */}
      {routerId && router && canManageRouter && (
        <div className="card mb-6">
          <h2 className="font-semibold text-slate-200 mb-5 flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-400" />
            Router Configuration
          </h2>

          <form onSubmit={saveRouter} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="form-label">Router Name</label>
                <input
                  className="input"
                  value={form.name || ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
              </div>

              <div>
                <label className="form-label">Group / Tag</label>
                <input
                  className="input"
                  placeholder="core, edge, branch"
                  value={form.group_tag || ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, group_tag: e.target.value }))
                  }
                />
              </div>

              <div>
                <label className="form-label">IP Address</label>
                <input
                  className="input"
                  value={form.ip_address || ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, ip_address: e.target.value }))
                  }
                />
              </div>

              <div>
                <label className="form-label">API Port</label>
                <input
                  className="input"
                  type="number"
                  value={form.api_port || 8728}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      api_port: parseInt(e.target.value || '8728', 10),
                    }))
                  }
                />
              </div>

              <div>
                <label className="form-label">API Username</label>
                <input
                  className="input"
                  value={form.api_username || ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, api_username: e.target.value }))
                  }
                />
              </div>

              <div>
                <label className="form-label">API Password</label>
                <input
                  className="input"
                  type="password"
                  placeholder="Leave blank to keep current"
                  value={form.api_password || ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, api_password: e.target.value }))
                  }
                />
              </div>

              <div className="col-span-2">
                <label className="form-label">Description</label>
                <input
                  className="input"
                  value={form.description || ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={saving} className="btn-primary">
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>

              <button
                type="button"
                onClick={() => setConfirmReboot(true)}
                className="btn-danger"
              >
                <Power className="w-4 h-4" />
                Reboot Router
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Readonly / viewer message */}
      {routerId && router && !canManageRouter && (
        <div className="card mb-6">
          <h2 className="font-semibold text-slate-200 mb-2 flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-400" />
            Router Configuration
          </h2>
          <p className="text-sm text-slate-400">
            Your account can view router data, but cannot edit router settings.
          </p>
        </div>
      )}

      {/* Change Password */}
      {canChangePassword && (
        <div className="card">
          <h2 className="font-semibold text-slate-200 mb-5 flex items-center gap-2">
            <Key className="w-4 h-4 text-blue-400" />
            Change User Password
          </h2>

          <form onSubmit={changePassword} className="space-y-4">
            <div>
              <label className="form-label">Current Password</label>
              <input
                className="input"
                type="password"
                value={pwForm.currentPassword}
                onChange={(e) =>
                  setPwForm((f) => ({
                    ...f,
                    currentPassword: e.target.value,
                  }))
                }
                required
              />
            </div>

            <div>
              <label className="form-label">New Password</label>
              <input
                className="input"
                type="password"
                value={pwForm.newPassword}
                onChange={(e) =>
                  setPwForm((f) => ({ ...f, newPassword: e.target.value }))
                }
                minLength={8}
                required
              />
            </div>

            <div>
              <label className="form-label">Confirm New Password</label>
              <input
                className="input"
                type="password"
                value={pwForm.confirmPassword}
                onChange={(e) =>
                  setPwForm((f) => ({
                    ...f,
                    confirmPassword: e.target.value,
                  }))
                }
                required
              />
            </div>

            <button
              type="submit"
              disabled={changingPw}
              className="btn-primary"
            >
              <Key className="w-4 h-4" />
              {changingPw ? 'Changing...' : 'Change Password'}
            </button>
          </form>
        </div>
      )}

      {/* Reboot confirm */}
      {confirmReboot && (
        <div className="modal-overlay">
          <div className="modal max-w-sm">
            <div className="modal-header">
              <h2 className="font-semibold text-amber-400 flex items-center gap-2">
                <Power className="w-4 h-4" />
                Reboot Router
              </h2>
            </div>

            <div className="modal-body">
              <p className="text-slate-300">
                Are you sure you want to reboot{' '}
                <strong className="text-white">{router?.name}</strong>?
              </p>
              <p className="text-slate-500 text-sm mt-2">
                All active connections will be dropped. The router will be
                unavailable for ~60 seconds.
              </p>
            </div>

            <div className="modal-footer">
              <button
                onClick={() => setConfirmReboot(false)}
                className="btn-secondary"
              >
                Cancel
              </button>

              <button
                onClick={reboot}
                disabled={rebooting}
                className="btn bg-amber-600 text-white hover:bg-amber-500"
              >
                {rebooting ? 'Rebooting...' : 'Yes, Reboot'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}