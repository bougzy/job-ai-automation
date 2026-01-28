import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { cvApi } from '../services/api';
import toast from 'react-hot-toast';
import { FileText, Plus, Download, Eye, Shield, Clock } from 'lucide-react';
import dayjs from 'dayjs';

export default function CVsPage() {
  const [cvs, setCvs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    loadCVs();
  }, []);

  const loadCVs = async () => {
    try {
      const { data } = await cvApi.list();
      setCvs(data.cvs);
    } catch {
      toast.error('Failed to load CVs');
    } finally {
      setLoading(false);
    }
  };

  const createMaster = async () => {
    setCreating(true);
    try {
      const { data } = await cvApi.createMaster();
      toast.success('Master CV created');
      navigate(`/cvs/${data.cv._id}`);
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create CV');
    } finally {
      setCreating(false);
    }
  };

  const downloadPDF = async (id: string, name: string) => {
    try {
      const { data } = await cvApi.downloadPDF(id);
      const url = window.URL.createObjectURL(new Blob([data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${name.replace(/\s+/g, '-')}.pdf`;
      link.click();
      window.URL.revokeObjectURL(url);
      toast.success('PDF downloaded');
    } catch (err: any) {
      toast.error('Failed to generate PDF');
    }
  };

  const typeColors: Record<string, string> = {
    master: 'badge-blue',
    role_optimized: 'badge-yellow',
    job_specific: 'badge-green',
  };

  const scoreColor = (score: number) => {
    if (score >= 80) return 'text-green-400';
    if (score >= 60) return 'text-yellow-400';
    return 'text-red-400';
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">My CVs</h1>
        <button onClick={createMaster} disabled={creating} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> {creating ? 'Creating...' : 'Create Master CV'}
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-dark-400">Loading...</div>
      ) : cvs.length === 0 ? (
        <div className="card text-center py-12">
          <FileText className="w-12 h-12 text-dark-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">No CVs Yet</h3>
          <p className="text-dark-400 mb-4">Create a Master CV from your profile to get started.</p>
          <button onClick={createMaster} className="btn-primary">Create Master CV</button>
        </div>
      ) : (
        <div className="grid gap-4">
          {cvs.map((cv) => (
            <div key={cv._id} className="card flex items-center justify-between">
              <div className="flex items-center gap-4">
                <FileText className="w-8 h-8 text-primary-400" />
                <div>
                  <div className="font-medium">{cv.name}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={typeColors[cv.type] || 'badge-gray'}>{cv.type.replace('_', ' ')}</span>
                    <span className="text-xs text-dark-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> v{cv.version}
                    </span>
                    <span className="text-xs text-dark-400">{dayjs(cv.updatedAt).format('MMM D, YYYY')}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                {cv.atsScore && (
                  <div className="text-center">
                    <div className={`text-lg font-bold ${scoreColor(cv.atsScore.overall)}`}>
                      {cv.atsScore.overall}
                    </div>
                    <div className="text-xs text-dark-400 flex items-center gap-1">
                      <Shield className="w-3 h-3" /> ATS
                    </div>
                  </div>
                )}
                <div className="flex gap-2">
                  <Link to={`/cvs/${cv._id}`} className="btn-secondary flex items-center gap-1 text-sm">
                    <Eye className="w-4 h-4" /> Edit
                  </Link>
                  <button onClick={() => downloadPDF(cv._id, cv.name)} className="btn-secondary flex items-center gap-1 text-sm">
                    <Download className="w-4 h-4" /> PDF
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
