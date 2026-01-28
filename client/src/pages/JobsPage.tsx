import { useState, useEffect } from 'react';
import { jobApi, applicationApi } from '../services/api';
import toast from 'react-hot-toast';
import {
  Search, Plus, Globe, Clock, MapPin, Briefcase,
  TrendingUp, CheckSquare, Square, Zap, Link as LinkIcon
} from 'lucide-react';
import dayjs from 'dayjs';

export default function JobsPage() {
  const [jobs, setJobs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [discovering, setDiscovering] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [addMode, setAddMode] = useState<'url' | 'text' | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    loadJobs();
  }, [page]);

  const loadJobs = async () => {
    try {
      const { data } = await jobApi.list({ page, limit: 20 });
      setJobs(data.jobs);
      setTotal(data.total);
    } catch {
      toast.error('Failed to load jobs');
    } finally {
      setLoading(false);
    }
  };

  const discover = async () => {
    setDiscovering(true);
    try {
      await jobApi.discover();
      toast.success('Job discovery started! Refresh in a few minutes to see results.');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to start discovery');
    } finally {
      setDiscovering(false);
    }
  };

  const addFromUrl = async () => {
    if (!urlInput.trim()) return;
    setAdding(true);
    try {
      await jobApi.addFromUrl(urlInput);
      setUrlInput('');
      setAddMode(null);
      loadJobs();
      toast.success('Job added');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to add job');
    } finally {
      setAdding(false);
    }
  };

  const addFromText = async () => {
    if (!textInput.trim()) return;
    setAdding(true);
    try {
      await jobApi.addFromText(textInput);
      setTextInput('');
      setAddMode(null);
      loadJobs();
      toast.success('Job added');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to parse job');
    } finally {
      setAdding(false);
    }
  };

  const toggleSelect = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const selectAll = () => {
    if (selected.size === jobs.length) setSelected(new Set());
    else setSelected(new Set(jobs.map(j => j._id)));
  };

  const batchApply = async (mode: 'manual' | 'automatic') => {
    if (selected.size === 0) return toast.error('Select jobs first');
    setApplying(true);
    try {
      const { data } = await applicationApi.createBatch({
        jobIds: Array.from(selected),
        mode,
        generateCoverLetters: true,
        optimizeCVs: true,
      });
      toast.success(`${data.applicationIds.length} applications queued, ${data.skipped.length} skipped`);
      setSelected(new Set());
      loadJobs();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Batch failed');
    } finally {
      setApplying(false);
    }
  };

  const freshnessColor = (job: any) => {
    if (!job.freshness) return 'text-dark-400';
    if (job.freshness.isFresh) return 'text-green-400';
    if (job.freshness.ageHours && job.freshness.ageHours < 72) return 'text-yellow-400';
    return 'text-red-400';
  };

  const freshnessLabel = (job: any) => {
    if (!job.freshness?.ageHours) return 'Unknown age';
    const hours = job.freshness.ageHours;
    if (hours < 1) return 'Just posted';
    if (hours < 24) return `${Math.round(hours)}h ago`;
    return `${Math.round(hours / 24)}d ago`;
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Jobs ({total})</h1>
        <div className="flex gap-2">
          <button onClick={() => setAddMode(addMode ? null : 'url')} className="btn-secondary flex items-center gap-1">
            <Plus className="w-4 h-4" /> Add Job
          </button>
          <button onClick={discover} disabled={discovering} className="btn-primary flex items-center gap-1">
            <Search className="w-4 h-4" /> {discovering ? 'Discovering...' : 'Auto-Discover'}
          </button>
        </div>
      </div>

      {/* Add Job Panel */}
      {addMode && (
        <div className="card mb-6">
          <div className="flex gap-2 mb-3">
            <button onClick={() => setAddMode('url')} className={`text-sm px-3 py-1 rounded ${addMode === 'url' ? 'bg-primary-600 text-white' : 'bg-dark-700 text-dark-300'}`}>
              From URL
            </button>
            <button onClick={() => setAddMode('text')} className={`text-sm px-3 py-1 rounded ${addMode === 'text' ? 'bg-primary-600 text-white' : 'bg-dark-700 text-dark-300'}`}>
              Paste Description
            </button>
          </div>
          {addMode === 'url' ? (
            <div className="flex gap-2">
              <input type="url" value={urlInput} onChange={e => setUrlInput(e.target.value)} className="input-field flex-1" placeholder="https://..." />
              <button onClick={addFromUrl} disabled={adding} className="btn-primary">{adding ? 'Adding...' : 'Add'}</button>
            </div>
          ) : (
            <div>
              <textarea value={textInput} onChange={e => setTextInput(e.target.value)} className="input-field h-32 resize-none mb-2" placeholder="Paste the job description here..." />
              <button onClick={addFromText} disabled={adding} className="btn-primary">{adding ? 'Parsing...' : 'Parse & Add'}</button>
            </div>
          )}
        </div>
      )}

      {/* Bulk actions */}
      {selected.size > 0 && (
        <div className="card mb-4 flex items-center justify-between bg-primary-900/20 border-primary-700">
          <span className="text-sm">{selected.size} job{selected.size > 1 ? 's' : ''} selected</span>
          <div className="flex gap-2">
            <button onClick={() => batchApply('manual')} disabled={applying} className="btn-secondary text-sm">
              Queue Manual
            </button>
            <button onClick={() => batchApply('automatic')} disabled={applying} className="btn-primary text-sm flex items-center gap-1">
              <Zap className="w-3 h-3" /> Auto-Apply
            </button>
          </div>
        </div>
      )}

      {/* Jobs list */}
      {loading ? (
        <div className="text-center py-12 text-dark-400">Loading...</div>
      ) : jobs.length === 0 ? (
        <div className="card text-center py-12">
          <Briefcase className="w-12 h-12 text-dark-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">No Jobs Yet</h3>
          <p className="text-dark-400">Add jobs manually or run auto-discovery.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center px-4">
            <button onClick={selectAll} className="mr-3 text-dark-400 hover:text-dark-200">
              {selected.size === jobs.length ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
            </button>
            <span className="text-xs text-dark-400">Select all</span>
          </div>

          {jobs.map(job => (
            <div key={job._id} className={`card flex items-start gap-3 cursor-pointer transition-colors ${selected.has(job._id) ? 'border-primary-500 bg-primary-900/10' : ''}`}
              onClick={() => toggleSelect(job._id)}>
              <button className="mt-1 text-dark-400" onClick={e => { e.stopPropagation(); toggleSelect(job._id); }}>
                {selected.has(job._id) ? <CheckSquare className="w-4 h-4 text-primary-400" /> : <Square className="w-4 h-4" />}
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{job.title}</span>
                  {job.category && <span className="badge-gray text-xs">{job.category}</span>}
                </div>
                <div className="flex items-center gap-3 mt-1 text-sm text-dark-400">
                  {job.company && <span>{job.company}</span>}
                  {job.location && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{job.location}</span>}
                  {job.remoteType && <span className="badge-blue text-xs">{job.remoteType}</span>}
                  {job.platform && <span className="flex items-center gap-1"><Globe className="w-3 h-3" />{job.platform}</span>}
                </div>
                <div className="flex items-center gap-3 mt-1">
                  <span className={`text-xs flex items-center gap-1 ${freshnessColor(job)}`}>
                    <Clock className="w-3 h-3" /> {freshnessLabel(job)}
                  </span>
                  {job.fitScore && (
                    <span className="text-xs flex items-center gap-1 text-primary-400">
                      <TrendingUp className="w-3 h-3" /> {job.fitScore.overall}% match
                    </span>
                  )}
                  {job.sourceUrl && (
                    <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-dark-400 hover:text-primary-400 flex items-center gap-1"
                      onClick={e => e.stopPropagation()}>
                      <LinkIcon className="w-3 h-3" /> View
                    </a>
                  )}
                </div>
              </div>
              {job.fitScore && (
                <div className="text-center">
                  <div className={`text-lg font-bold ${
                    job.fitScore.overall >= 70 ? 'text-green-400' :
                    job.fitScore.overall >= 40 ? 'text-yellow-400' : 'text-red-400'
                  }`}>{job.fitScore.overall}%</div>
                  <div className="text-xs text-dark-400">Fit</div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {total > 20 && (
        <div className="flex justify-center gap-2 mt-6">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="btn-secondary text-sm">Prev</button>
          <span className="px-3 py-2 text-sm text-dark-400">Page {page} of {Math.ceil(total / 20)}</span>
          <button onClick={() => setPage(p => p + 1)} disabled={page >= Math.ceil(total / 20)} className="btn-secondary text-sm">Next</button>
        </div>
      )}
    </div>
  );
}
