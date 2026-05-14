import { useState, useEffect, useCallback } from 'react';
import { Users, Plus, Edit, Trash2, Key, RefreshCw, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import useAuthStore from '../store/authStore';

const ROLES = ['superadmin', 'admin', 'write', 'readonly'];

function UserModal({ user, onClose, onSave }) {
  const [form, setForm] = useState(
    user || {
      username: '',
      email: '',
      password: '',
      full_name: '',
      role: 'readonly',
      is_active: true,
    },
  );
  const [saving, setSaving] = useState(false);
  const isEdit = !!user?.id;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      await onSave(form);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h2 className="font-semibold">{isEdit ? 'Edit User' : 'Add User'}</h2>
          <button type="button" onClick={onClose} className="btn-icon">×</button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="form-label">Username *</label>
                <input
                  className="input"
                  value={form.username}
                  onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                  required
                  disabled={isEdit}
                />
              </div>

              <div>
                <label className="form-label">Full Name</label>
                <input
                  className="input"
                  value={form.full_name || ''}
                  onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                />
              </div>

              <div className="col-span-2">
                <label className="form-label">Email *</label>
                <input
                  className="input"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  required
                />
              </div>

              {!isEdit && (
                <div className="col-span-2">
                  <label className="form-label">Password *</label>
                  <input
                    className="input"
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    required
                    minLength={8}
                  />
                </div>
              )}

              <div>
                <label className="form-label">Role *</label>
                <select
                  className="select"
                  value={form.role || 'readonly'}
                  onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              {isEdit && (
                <div className="flex items-end">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded"
                      checked={form.is_active !== false}
                      onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                    />
                    <span className="text-sm text-slate-400">Active</span>
                  </label>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-400 leading-5">
              <div><strong className="text-slate-300">write</strong> role = can change router configuration only.</div>
              <div>It cannot manage panel users, add/delete routers, bulk add routers, or run superadmin raw batch terminal.</div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : isEdit ? 'Update' : 'Create User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ResetPasswordModal({ user, onClose }) {
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      await api.put(`/users/${user.id}/reset-password`, { newPassword: password });
      toast.success('Password reset successfully');
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal max-w-sm">
        <div className="modal-header">
          <h2 className="font-semibold">Reset Password</h2>
          <button type="button" onClick={onClose} className="btn-icon">×</button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <p className="text-sm text-slate-400 mb-4">
              Reset password for <strong className="text-slate-200">{user.username}</strong>
            </p>

            <input
              className="input"
              type="password"
              placeholder="New password (min 8 chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
          </div>

          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Resetting...' : 'Reset'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function RoleBadge({ role }) {
  const map = {
    superadmin: 'badge-red',
    admin: 'badge-blue',
    write: 'badge-green',
    readonly: 'badge-gray',
  };

  return <span className={map[role] || 'badge-gray'}>{role}</span>;
}

export default function UsersPage() {
  const { user: currentUser } = useAuthStore();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null);
  const [resetModal, setResetModal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);

    try {
      const res = await api.get(`/users?search=${search}`);
      setUsers(res.data.users);
    } catch (err) {
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const saveUser = async (form) => {
    try {
      if (form.id) {
        await api.put(`/users/${form.id}`, form);
        toast.success('User updated');
      } else {
        await api.post('/users', form);
        toast.success('User created');
      }

      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Save failed');
      throw err;
    }
  };

  const deleteUser = async () => {
    try {
      await api.delete(`/users/${deleteTarget.id}`);
      toast.success('User deleted');
      setDeleteTarget(null);
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Delete failed');
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-400" />
            User Management
          </h1>
          <p className="page-subtitle">{users.length} users registered</p>
        </div>

        <button onClick={() => setModal({})} className="btn-primary">
          <Plus className="w-4 h-4" />
          Add User
        </button>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            className="input pl-9 w-64"
            placeholder="Search users..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <button onClick={fetchUsers} className="btn-icon">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              <th>Last Login</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="text-center py-10 text-slate-500">Loading...</td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center py-10 text-slate-500">No users found</td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-blue-600/20 flex items-center justify-center text-sm font-semibold text-blue-400">
                        {u.username.charAt(0).toUpperCase()}
                      </div>

                      <div>
                        <div className="font-medium text-slate-200">{u.username}</div>
                        <div className="text-xs text-slate-500">{u.full_name || '—'}</div>
                      </div>
                    </div>
                  </td>

                  <td className="text-slate-400">{u.email}</td>
                  <td><RoleBadge role={u.role} /></td>
                  <td>
                    <span className={u.is_active ? 'badge-green' : 'badge-red'}>
                      {u.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="text-slate-500 text-xs">
                    {u.last_login ? new Date(u.last_login).toLocaleDateString() : 'Never'}
                  </td>
                  <td>
                    <div className="flex gap-1">
                      <button onClick={() => setModal(u)} className="btn-icon" title="Edit">
                        <Edit className="w-3.5 h-3.5" />
                      </button>

                      <button onClick={() => setResetModal(u)} className="btn-icon text-amber-400" title="Reset password">
                        <Key className="w-3.5 h-3.5" />
                      </button>

                      {u.id !== currentUser?.id && (
                        <button onClick={() => setDeleteTarget(u)} className="btn-icon text-red-400" title="Delete">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {modal !== null && (
        <UserModal
          user={modal.id ? modal : null}
          onClose={() => setModal(null)}
          onSave={saveUser}
        />
      )}

      {resetModal && (
        <ResetPasswordModal user={resetModal} onClose={() => setResetModal(null)} />
      )}

      {deleteTarget && (
        <div className="modal-overlay">
          <div className="modal max-w-sm">
            <div className="modal-header">
              <h2 className="font-semibold text-red-400">Delete User</h2>
            </div>

            <div className="modal-body">
              <p className="text-slate-300">
                Delete <strong className="text-white">{deleteTarget.username}</strong>? This cannot be undone.
              </p>
            </div>

            <div className="modal-footer">
              <button onClick={() => setDeleteTarget(null)} className="btn-secondary">Cancel</button>
              <button onClick={deleteUser} className="btn bg-red-600 text-white hover:bg-red-500">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
