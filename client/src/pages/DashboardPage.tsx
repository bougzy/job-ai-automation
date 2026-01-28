import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { applicationApi } from '../services/api';
import { useStore } from '../store/useStore';
import {
  Send, CheckCircle, XCircle, Clock, CalendarCheck, Award,
  TrendingUp, Zap, RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function DashboardPage() {
  const { user, profile } = useStore();
  const [stats, setStats] = useState<any>(null);
  const [recent, setRecent] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [runningPipeline, setRunningPipeline] = useState(false);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      const { data } = await applicationApi.getDashboard();
      setStats(data.stats);
      setRecent(data.recentActivity);
    } catch {
      // Dashboard might be empty for new users
    } finally {
      setLoading(false);
    }
  };

  const runPipeline = async () => {
    setRunningPipeline(true);
    try {
      const { data } = await applicationApi.runAutoPipeline();
      toast.success(`Found ${data.jobsFound} jobs, matched ${data.jobsMatched}, queued ${data.applicationsQueued} applications`);
      loadDashboard();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Pipeline failed');
    } finally {
      setRunningPipeline(false);
    }
  };

  const statCards = stats ? [
    { label: 'Total Applications', value: stats.total, icon: Send, color: 'text-blue-400' },
    { label: 'Submitted', value: stats.submitted, icon: CheckCircle, color: 'text-green-400' },
    { label: 'Pending', value: stats.pending, icon: Clock, color: 'text-yellow-400' },
    { label: 'Failed', value: stats.failed, icon: XCircle, color: 'text-red-400' },
    { label: 'Interviews', value: stats.interviews, icon: CalendarCheck, color: 'text-purple-400' },
    { label: 'Offers', value: stats.offers, icon: Award, color: 'text-emerald-400' },
  ] : [];

  const statusColors: Record<string, string> = {
    submitted: 'badge-green',
    queued: 'badge-blue',
    in_progress: 'badge-yellow',
    failed: 'badge-red',
    paused_captcha: 'badge-yellow',
    paused_mfa: 'badge-yellow',
  };

  const responseColors: Record<string, string> = {
    interview: 'badge-green',
    offer: 'badge-green',
    positive: 'badge-blue',
    rejection: 'badge-red',
    negative: 'badge-red',
    none: 'badge-gray',
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-dark-400">Welcome back, {user?.fullName}</p>
        </div>
        <div className="flex gap-3">
          <button onClick={loadDashboard} className="btn-secondary flex items-center gap-2">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
          <button onClick={runPipeline} disabled={runningPipeline} className="btn-primary flex items-center gap-2">
            <Zap className="w-4 h-4" /> {runningPipeline ? 'Running...' : 'Auto-Discover & Apply'}
          </button>
        </div>
      </div>

      {!profile && (
        <div className="card mb-6 border-primary-600/50 bg-primary-900/10">
          <h3 className="font-semibold mb-2">Get Started</h3>
          <p className="text-dark-400 mb-3">Upload your CV to create your profile and start applying to jobs automatically.</p>
          <Link to="/profile" className="btn-primary inline-block">Set Up Profile</Link>
        </div>
      )}

      {/* Stats grid */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
          {statCards.map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="card text-center">
              <Icon className={`w-6 h-6 ${color} mx-auto mb-2`} />
              <div className="text-2xl font-bold">{value}</div>
              <div className="text-xs text-dark-400">{label}</div>
            </div>
          ))}
        </div>
      )}

      {stats && (
        <div className="card mb-6">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-5 h-5 text-primary-400" />
            <span className="font-medium">Today's Progress</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex-1 bg-dark-800 rounded-full h-3">
              <div
                className="bg-primary-500 h-3 rounded-full transition-all"
                style={{ width: `${Math.min(100, (stats.todayCount / (user?.settings?.maxDailyApplications || 25)) * 100)}%` }}
              />
            </div>
            <span className="text-sm text-dark-400">
              {stats.todayCount} / {user?.settings?.maxDailyApplications || 25} daily
            </span>
          </div>
        </div>
      )}

      {/* Recent activity */}
      <div className="card">
        <h3 className="font-semibold mb-4">Recent Activity</h3>
        {recent.length === 0 ? (
          <p className="text-dark-400 text-center py-8">No applications yet. Start by adding jobs or running auto-discovery.</p>
        ) : (
          <div className="space-y-3">
            {recent.map((item: any) => (
              <div key={item._id} className="flex items-center justify-between py-2 border-b border-dark-800 last:border-0">
                <div>
                  <div className="font-medium text-sm">{item.jobId?.title || 'Unknown Job'}</div>
                  <div className="text-xs text-dark-400">{item.jobId?.company}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={statusColors[item.status] || 'badge-gray'}>{item.status}</span>
                  {item.responseType !== 'none' && (
                    <span className={responseColors[item.responseType] || 'badge-gray'}>{item.responseType}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
