import { useState, useEffect } from 'react';
import { applicationApi } from '../services/api';
import toast from 'react-hot-toast';
import {
  Send, CheckCircle, XCircle, Clock, AlertTriangle,
  MessageSquare, GraduationCap, ChevronDown, ChevronUp
} from 'lucide-react';
import dayjs from 'dayjs';

export default function ApplicationsPage() {
  const [apps, setApps] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [responseText, setResponseText] = useState('');
  const [classifying, setClassifying] = useState(false);

  useEffect(() => {
    loadApps();
  }, [page, filter]);

  const loadApps = async () => {
    try {
      const params: any = { page, limit: 20 };
      if (filter) params.status = filter;
      const { data } = await applicationApi.list(params);
      setApps(data.applications);
      setTotal(data.total);
    } catch {
      toast.error('Failed to load applications');
    } finally {
      setLoading(false);
    }
  };

  const submitResponse = async (appId: string) => {
    if (!responseText.trim()) return;
    setClassifying(true);
    try {
      await applicationApi.recordResponse(appId, responseText);
      toast.success('Response submitted for AI classification');
      setResponseText('');
      loadApps();
    } catch (err: any) {
      toast.error('Failed to submit response');
    } finally {
      setClassifying(false);
    }
  };

  const getInterviewPrep = async (appId: string) => {
    try {
      const { data } = await applicationApi.getInterviewPrep(appId);
      // For now, display in a toast - in production this would be a modal
      toast.success(`Interview prep generated with ${data.prep.likelyQuestions.length} questions`);
    } catch (err: any) {
      toast.error('Failed to generate prep materials');
    }
  };

  const statusIcons: Record<string, any> = {
    queued: Clock,
    in_progress: Clock,
    submitted: CheckCircle,
    failed: XCircle,
    paused_captcha: AlertTriangle,
    paused_mfa: AlertTriangle,
    manual_required: AlertTriangle,
    skipped: XCircle,
  };

  const statusColors: Record<string, string> = {
    queued: 'badge-blue',
    in_progress: 'badge-yellow',
    submitted: 'badge-green',
    failed: 'badge-red',
    paused_captcha: 'badge-yellow',
    paused_mfa: 'badge-yellow',
    manual_required: 'badge-yellow',
    skipped: 'badge-gray',
  };

  const responseColors: Record<string, string> = {
    none: '',
    positive: 'badge-blue',
    interview: 'badge-green',
    offer: 'badge-green',
    rejection: 'badge-red',
    negative: 'badge-red',
  };

  const FILTERS = ['', 'queued', 'submitted', 'failed', 'paused_captcha'];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Applications ({total})</h1>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {FILTERS.map(f => (
          <button
            key={f || 'all'}
            onClick={() => { setFilter(f); setPage(1); }}
            className={`text-sm px-3 py-1.5 rounded-lg transition-colors ${
              filter === f ? 'bg-primary-600 text-white' : 'bg-dark-800 text-dark-300 hover:bg-dark-700'
            }`}
          >
            {f || 'All'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-12 text-dark-400">Loading...</div>
      ) : apps.length === 0 ? (
        <div className="card text-center py-12">
          <Send className="w-12 h-12 text-dark-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">No Applications</h3>
          <p className="text-dark-400">Go to Jobs to start applying.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {apps.map(app => {
            const StatusIcon = statusIcons[app.status] || Clock;
            const expanded = expandedId === app._id;

            return (
              <div key={app._id} className="card">
                <div
                  className="flex items-center justify-between cursor-pointer"
                  onClick={() => setExpandedId(expanded ? null : app._id)}
                >
                  <div className="flex items-center gap-3">
                    <StatusIcon className={`w-5 h-5 ${
                      app.status === 'submitted' ? 'text-green-400' :
                      app.status === 'failed' ? 'text-red-400' : 'text-yellow-400'
                    }`} />
                    <div>
                      <div className="font-medium">{app.jobId?.title || 'Unknown Job'}</div>
                      <div className="text-sm text-dark-400">
                        {app.jobId?.company} {app.platform ? `via ${app.platform}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="flex gap-2">
                        <span className={statusColors[app.status]}>{app.status.replace('_', ' ')}</span>
                        {app.responseType !== 'none' && (
                          <span className={responseColors[app.responseType]}>{app.responseType}</span>
                        )}
                      </div>
                      <div className="text-xs text-dark-400 mt-1">
                        ATS: {app.atsScore} | Fit: {app.jobFitScore}% | {dayjs(app.createdAt).format('MMM D')}
                      </div>
                    </div>
                    {expanded ? <ChevronUp className="w-4 h-4 text-dark-400" /> : <ChevronDown className="w-4 h-4 text-dark-400" />}
                  </div>
                </div>

                {expanded && (
                  <div className="mt-4 pt-4 border-t border-dark-700 space-y-3">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                      <div><span className="text-dark-400">Mode:</span> {app.mode}</div>
                      <div><span className="text-dark-400">ATS Score:</span> {app.atsScore}</div>
                      <div><span className="text-dark-400">Fit Score:</span> {app.jobFitScore}%</div>
                      <div><span className="text-dark-400">Applied:</span> {app.appliedAt ? dayjs(app.appliedAt).format('MMM D, h:mm a') : 'Not yet'}</div>
                    </div>

                    {app.failureReason && (
                      <div className="p-2 bg-red-900/20 border border-red-800 rounded text-sm text-red-400">
                        {app.failureReason}
                      </div>
                    )}

                    {app.responseDetails && (
                      <div className="p-2 bg-dark-800 rounded text-sm">
                        <span className="text-dark-400">Response: </span>{app.responseDetails}
                      </div>
                    )}

                    {app.coverLetter && (
                      <div className="p-3 bg-dark-800 rounded text-sm">
                        <div className="text-dark-400 text-xs mb-1">Cover Letter:</div>
                        <div className="whitespace-pre-wrap">{app.coverLetter}</div>
                      </div>
                    )}

                    <div className="flex gap-2">
                      {/* Record response */}
                      <div className="flex-1">
                        <input
                          type="text"
                          value={expandedId === app._id ? responseText : ''}
                          onChange={e => setResponseText(e.target.value)}
                          className="input-field text-sm"
                          placeholder="Paste response email to classify..."
                          onClick={e => e.stopPropagation()}
                        />
                      </div>
                      <button
                        onClick={e => { e.stopPropagation(); submitResponse(app._id); }}
                        disabled={classifying}
                        className="btn-secondary text-sm flex items-center gap-1"
                      >
                        <MessageSquare className="w-3 h-3" /> Classify
                      </button>
                      {(app.responseType === 'interview' || app.responseType === 'positive') && (
                        <button
                          onClick={e => { e.stopPropagation(); getInterviewPrep(app._id); }}
                          className="btn-primary text-sm flex items-center gap-1"
                        >
                          <GraduationCap className="w-3 h-3" /> Prep
                        </button>
                      )}
                    </div>

                    {/* Audit log */}
                    {app.auditLog?.length > 0 && (
                      <div>
                        <div className="text-xs text-dark-400 mb-1">Audit Trail:</div>
                        <div className="space-y-1 max-h-32 overflow-auto">
                          {app.auditLog.map((entry: any, i: number) => (
                            <div key={i} className="text-xs text-dark-500">
                              {dayjs(entry.timestamp).format('HH:mm:ss')} [{entry.agent || 'system'}] {entry.action}: {entry.details}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {total > 20 && (
        <div className="flex justify-center gap-2 mt-6">
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="btn-secondary text-sm">Prev</button>
          <span className="px-3 py-2 text-sm text-dark-400">Page {page}</span>
          <button onClick={() => setPage(p => p + 1)} disabled={apps.length < 20} className="btn-secondary text-sm">Next</button>
        </div>
      )}
    </div>
  );
}
