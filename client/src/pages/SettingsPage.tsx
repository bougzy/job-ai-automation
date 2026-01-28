import { useState, useEffect } from 'react';
import { useStore } from '../store/useStore';
import { authApi } from '../services/api';
import toast from 'react-hot-toast';
import { Save, Bell, Zap, Shield } from 'lucide-react';

export default function SettingsPage() {
  const { user, loadUser } = useStore();
  const [settings, setSettings] = useState<any>({});
  const [notificationEmail, setNotificationEmail] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setSettings(user.settings || {});
      setNotificationEmail(user.notificationEmail || user.email || '');
    }
  }, [user]);

  const save = async () => {
    setSaving(true);
    try {
      await authApi.updateSettings({ settings, notificationEmail });
      await loadUser();
      toast.success('Settings saved');
    } catch (err: any) {
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Settings</h1>

      {/* Notification Settings */}
      <div className="card mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Bell className="w-5 h-5 text-primary-400" />
          <h2 className="text-lg font-semibold">Notifications</h2>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1">Notification Email</label>
            <input
              type="email"
              value={notificationEmail}
              onChange={e => setNotificationEmail(e.target.value)}
              className="input-field max-w-md"
              placeholder="Where to send notifications"
            />
          </div>

          {[
            { key: 'notifyOnApplication', label: 'Notify when applications are sent' },
            { key: 'notifyOnResponse', label: 'Notify when responses are received' },
            { key: 'notifyOnJobMatch', label: 'Notify when matching jobs are found' },
          ].map(({ key, label }) => (
            <label key={key} className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings[key] ?? true}
                onChange={e => setSettings({ ...settings, [key]: e.target.checked })}
                className="w-4 h-4 rounded border-dark-600 bg-dark-800 text-primary-500 focus:ring-primary-500"
              />
              <span className="text-sm">{label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Automation Settings */}
      <div className="card mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Zap className="w-5 h-5 text-primary-400" />
          <h2 className="text-lg font-semibold">Automation</h2>
        </div>

        <div className="space-y-4">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoApplyEnabled ?? false}
              onChange={e => setSettings({ ...settings, autoApplyEnabled: e.target.checked })}
              className="w-4 h-4 rounded border-dark-600 bg-dark-800 text-primary-500 focus:ring-primary-500"
            />
            <div>
              <span className="text-sm font-medium">Enable Auto-Apply</span>
              <p className="text-xs text-dark-400">System will automatically discover and apply to matching jobs</p>
            </div>
          </label>

          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1">Max Daily Applications</label>
            <input
              type="number"
              value={settings.maxDailyApplications ?? 25}
              onChange={e => setSettings({ ...settings, maxDailyApplications: parseInt(e.target.value, 10) })}
              className="input-field max-w-xs"
              min={1}
              max={50}
            />
            <p className="text-xs text-dark-400 mt-1">Maximum 50 per day for compliance</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-dark-300 mb-1">Auto-Apply Categories (comma separated)</label>
            <input
              type="text"
              value={(settings.autoApplyCategories || []).join(', ')}
              onChange={e => setSettings({
                ...settings,
                autoApplyCategories: e.target.value.split(',').map((s: string) => s.trim()).filter(Boolean),
              })}
              className="input-field"
              placeholder="frontend, backend, ai-ml, web3"
            />
          </div>
        </div>
      </div>

      {/* ATS Settings */}
      <div className="card mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="w-5 h-5 text-primary-400" />
          <h2 className="text-lg font-semibold">ATS Compliance</h2>
        </div>

        <div>
          <label className="block text-sm font-medium text-dark-300 mb-1">Minimum ATS Score Threshold</label>
          <input
            type="number"
            value={settings.atsScoreThreshold ?? 60}
            onChange={e => setSettings({ ...settings, atsScoreThreshold: parseInt(e.target.value, 10) })}
            className="input-field max-w-xs"
            min={0}
            max={100}
          />
          <p className="text-xs text-dark-400 mt-1">CVs scoring below this will warn before download</p>
        </div>
      </div>

      <button onClick={save} disabled={saving} className="btn-primary flex items-center gap-2">
        <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save All Settings'}
      </button>
    </div>
  );
}
