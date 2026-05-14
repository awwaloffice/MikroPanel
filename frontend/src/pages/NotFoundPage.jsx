import { useNavigate } from 'react-router-dom';
import { Home, AlertTriangle } from 'lucide-react';

export default function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="text-center">
        <AlertTriangle className="w-16 h-16 text-amber-400 mx-auto mb-4" />
        <h1 className="text-6xl font-bold text-slate-100 mb-2">404</h1>
        <p className="text-slate-500 mb-6">Page not found</p>
        <button onClick={() => navigate('/routers')} className="btn-primary">
          <Home className="w-4 h-4" />Go Home
        </button>
      </div>
    </div>
  );
}
