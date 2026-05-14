import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { RefreshCw, Plus, Trash2, Edit, Layers } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

function PoolModal({ pool, onClose, onSave }) {
  const [form, setForm] = useState(pool || { name: '', ranges: '', comment: '' });
  const [saving, setSaving] = useState(false);
  const handleSubmit = async (e) => { e.preventDefault(); setSaving(true); try { await onSave(form); onClose(); } finally { setSaving(false); } };
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header"><h2 className="font-semibold">{pool ? 'Edit Pool' : 'Add IP Pool'}</h2><button onClick={onClose} className="btn-icon">×</button></div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">
            <div><label className="form-label">Pool Name *</label><input className="input" placeholder="dhcp-pool" value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))} required /></div>
            <div><label className="form-label">IP Range(s) *</label><input className="input" placeholder="192.168.1.10-192.168.1.200" value={form.ranges} onChange={e => setForm(f => ({...f, ranges: e.target.value}))} required /><p className="text-xs text-slate-600 mt-1">Comma-separate multiple ranges</p></div>
            <div><label className="form-label">Next Pool</label><input className="input" placeholder="none" value={form['next-pool'] || ''} onChange={e => setForm(f => ({...f, 'next-pool': e.target.value}))} /></div>
            <div><label className="form-label">Comment</label><input className="input" value={form.comment || ''} onChange={e => setForm(f => ({...f, comment: e.target.value}))} /></div>
          </div>
          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function PoolsPage() {
  const { routerId } = useParams();
  const [pools, setPools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchPools = useCallback(async () => {
    setLoading(true);
    try { const res = await api.get(`/routers/${routerId}/pools`); setPools(res.data); }
    catch (err) { toast.error(err.response?.data?.error || 'Failed to load pools'); }
    finally { setLoading(false); }
  }, [routerId]);

  useEffect(() => { fetchPools(); }, [fetchPools]);

  const savePool = async (form) => {
    try {
      if (form['.id']) { await api.put(`/routers/${routerId}/pools/${form['.id']}`, form); toast.success('Pool updated'); }
      else { await api.post(`/routers/${routerId}/pools`, form); toast.success('Pool created'); }
      fetchPools();
    } catch (err) { toast.error(err.response?.data?.error || 'Save failed'); throw err; }
  };

  const deletePool = async () => {
    try { await api.delete(`/routers/${routerId}/pools/${deleteTarget['.id']}`); toast.success('Pool deleted'); setDeleteTarget(null); fetchPools(); }
    catch { toast.error('Delete failed'); }
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="page-title flex items-center gap-2"><Layers className="w-5 h-5 text-blue-400" />IP Pools</h1>
          <p className="page-subtitle">{pools.length} pools configured</p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchPools} className="btn-icon"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
          <button onClick={() => setModal({})} className="btn-primary"><Plus className="w-4 h-4" />Add Pool</button>
        </div>
      </div>

      <div className="table-container">
        <table className="data-table">
          <thead><tr><th>Name</th><th>Ranges</th><th>Used</th><th>Next Pool</th><th>Comment</th><th>Actions</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={6} className="text-center py-10 text-slate-500">Loading...</td></tr>
             : pools.length === 0 ? <tr><td colSpan={6} className="text-center py-10 text-slate-500">No IP pools configured</td></tr>
             : pools.map(p => (
              <tr key={p['.id']}>
                <td className="font-medium text-slate-100">{p.name}</td>
                <td className="font-mono text-xs text-slate-300">{p.ranges}</td>
                <td className="text-slate-400">{p['used'] || '—'}</td>
                <td className="text-slate-400">{p['next-pool'] || 'none'}</td>
                <td className="text-slate-500 text-xs">{p.comment || '—'}</td>
                <td>
                  <div className="flex gap-1">
                    <button onClick={() => setModal(p)} className="btn-icon"><Edit className="w-3.5 h-3.5" /></button>
                    <button onClick={() => setDeleteTarget(p)} className="btn-icon text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal !== null && <PoolModal pool={modal['.id'] ? modal : null} onClose={() => setModal(null)} onSave={savePool} />}

      {deleteTarget && (
        <div className="modal-overlay">
          <div className="modal max-w-sm">
            <div className="modal-header"><h2 className="font-semibold text-red-400">Delete Pool</h2></div>
            <div className="modal-body"><p className="text-slate-300">Delete pool <strong className="text-white">{deleteTarget.name}</strong>?</p></div>
            <div className="modal-footer">
              <button onClick={() => setDeleteTarget(null)} className="btn-secondary">Cancel</button>
              <button onClick={deletePool} className="btn bg-red-600 text-white hover:bg-red-500">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
