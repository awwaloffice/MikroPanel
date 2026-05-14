import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { RefreshCw, Plus, Trash2, Server } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

const TABS = ['servers', 'leases'];

function AddLeaseModal({ onClose, onSave }) {
  const [form, setForm] = useState({ address: '', 'mac-address': '', comment: '' });
  const [saving, setSaving] = useState(false);
  const handleSubmit = async (e) => {
    e.preventDefault(); setSaving(true);
    try { await onSave(form); onClose(); } finally { setSaving(false); }
  };
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header"><h2 className="font-semibold">Add Static Lease</h2><button onClick={onClose} className="btn-icon">×</button></div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body space-y-4">
            <div><label className="form-label">IP Address *</label><input className="input" placeholder="192.168.1.100" value={form.address} onChange={e => setForm(f => ({...f, address: e.target.value}))} required /></div>
            <div><label className="form-label">MAC Address *</label><input className="input" placeholder="AA:BB:CC:DD:EE:FF" value={form['mac-address']} onChange={e => setForm(f => ({...f, 'mac-address': e.target.value}))} required /></div>
            <div><label className="form-label">Comment</label><input className="input" value={form.comment} onChange={e => setForm(f => ({...f, comment: e.target.value}))} /></div>
          </div>
          <div className="modal-footer">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Add Lease'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function DHCPPage() {
  const { routerId } = useParams();
  const [tab, setTab] = useState('servers');
  const [servers, setServers] = useState([]);
  const [leases, setLeases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [s, l] = await Promise.all([
        api.get(`/routers/${routerId}/dhcp/servers`),
        api.get(`/routers/${routerId}/dhcp/leases`),
      ]);
      setServers(s.data); setLeases(l.data);
    } catch (err) { toast.error(err.response?.data?.error || 'Failed to load DHCP data'); }
    finally { setLoading(false); }
  }, [routerId]);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const deleteLease = async (id) => {
    try { await api.delete(`/routers/${routerId}/dhcp/leases/${id}`); toast.success('Lease deleted'); fetchAll(); }
    catch { toast.error('Delete failed'); }
  };

  const addLease = async (form) => {
    try { await api.post(`/routers/${routerId}/dhcp/leases`, form); toast.success('Lease added'); fetchAll(); }
    catch (err) { toast.error(err.response?.data?.error || 'Failed'); throw err; }
  };

  const filteredLeases = leases.filter(l => !search ||
    l.address?.includes(search) || l['mac-address']?.toLowerCase().includes(search.toLowerCase()) ||
    l['host-name']?.toLowerCase().includes(search.toLowerCase()) || l.comment?.toLowerCase().includes(search.toLowerCase())
  );

  const activeLeasesCount = leases.filter(l => l.status === 'bound').length;

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="page-title flex items-center gap-2"><Server className="w-5 h-5 text-blue-400" />DHCP</h1>
          <p className="page-subtitle">{servers.length} servers · {activeLeasesCount} active leases of {leases.length} total</p>
        </div>
        <button onClick={fetchAll} className="btn-icon"><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></button>
      </div>

      <div className="flex gap-1 p-1 bg-slate-800/50 rounded-lg w-fit mb-6">
        {TABS.map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium capitalize transition-all ${tab === t ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
            {t} ({t === 'servers' ? servers.length : leases.length})
          </button>
        ))}
      </div>

      {tab === 'servers' && (
        <div className="table-container">
          <table className="data-table">
            <thead><tr><th>Name</th><th>Interface</th><th>Address Pool</th><th>Lease Time</th><th>Status</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={5} className="text-center py-10 text-slate-500">Loading...</td></tr>
               : servers.length === 0 ? <tr><td colSpan={5} className="text-center py-10 text-slate-500">No DHCP servers configured</td></tr>
               : servers.map(s => (
                <tr key={s['.id']}>
                  <td className="font-medium">{s.name}</td>
                  <td><span className="badge-blue">{s.interface}</span></td>
                  <td className="font-mono text-xs text-slate-400">{s['address-pool'] || '—'}</td>
                  <td className="text-slate-400">{s['lease-time'] || '—'}</td>
                  <td><span className={s.disabled === 'true' ? 'badge-red' : 'badge-green'}>{s.disabled === 'true' ? 'Disabled' : 'Running'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'leases' && (
        <>
          <div className="flex items-center gap-3 mb-4">
            <input className="input max-w-sm" placeholder="Search leases..." value={search} onChange={e => setSearch(e.target.value)} />
            <button onClick={() => setShowAdd(true)} className="btn-primary ml-auto"><Plus className="w-4 h-4" />Add Static Lease</button>
          </div>
          <div className="table-container">
            <table className="data-table">
              <thead><tr><th>IP Address</th><th>MAC Address</th><th>Hostname</th><th>Status</th><th>Expires</th><th>Comment</th><th>Actions</th></tr></thead>
              <tbody>
                {loading ? <tr><td colSpan={7} className="text-center py-10 text-slate-500">Loading...</td></tr>
                 : filteredLeases.length === 0 ? <tr><td colSpan={7} className="text-center py-10 text-slate-500">No leases found</td></tr>
                 : filteredLeases.map(l => (
                  <tr key={l['.id']}>
                    <td className="font-mono">{l.address}</td>
                    <td className="font-mono text-xs text-slate-400">{l['mac-address']}</td>
                    <td className="text-slate-300">{l['host-name'] || '—'}</td>
                    <td>
                      {l.status === 'bound' ? <span className="badge-green">Bound</span>
                       : l.status === 'waiting' ? <span className="badge-yellow">Waiting</span>
                       : l['address-lists'] ? <span className="badge-blue">Static</span>
                       : <span className="badge-gray">{l.status || 'static'}</span>}
                    </td>
                    <td className="text-slate-500 text-xs">{l['expires-after'] || 'Never'}</td>
                    <td className="text-slate-500 text-xs">{l.comment || '—'}</td>
                    <td><button onClick={() => deleteLease(l['.id'])} className="btn-icon text-red-400"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {showAdd && <AddLeaseModal onClose={() => setShowAdd(false)} onSave={addLease} />}
    </div>
  );
}
