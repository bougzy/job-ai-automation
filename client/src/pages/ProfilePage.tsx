import { useState, useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';
import { profileApi } from '../services/api';
import toast from 'react-hot-toast';
import { Upload, Plus, X, Save, Briefcase } from 'lucide-react';

export default function ProfilePage() {
  const { profile, loadProfile } = useStore();
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editData, setEditData] = useState<any>(null);
  const [newSkill, setNewSkill] = useState({ name: '', level: 'intermediate', category: 'other' });
  const [prefsData, setPrefsData] = useState<any>({});
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile) {
      setEditData({
        fullName: profile.fullName,
        email: profile.email,
        phone: profile.phone || '',
        location: profile.location || '',
        linkedIn: profile.linkedIn || '',
        github: profile.github || '',
        portfolio: profile.portfolio || '',
        summary: profile.summary || '',
      });
      setPrefsData(profile.preferences || {});
    }
  }, [profile]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword'];
    if (!validTypes.includes(file.type)) {
      toast.error('Please upload a PDF or DOCX file');
      return;
    }

    setUploading(true);
    try {
      await profileApi.uploadCV(file);
      await loadProfile();
      toast.success('CV parsed successfully! Review your profile below.');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to parse CV');
    } finally {
      setUploading(false);
    }
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      await profileApi.update(editData);
      await loadProfile();
      toast.success('Profile saved');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const savePreferences = async () => {
    try {
      await profileApi.updatePreferences(prefsData);
      await loadProfile();
      toast.success('Preferences saved');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to save preferences');
    }
  };

  const addSkill = async () => {
    if (!newSkill.name.trim()) return;
    try {
      await profileApi.addSkill(newSkill);
      setNewSkill({ name: '', level: 'intermediate', category: 'other' });
      await loadProfile();
    } catch (err: any) {
      toast.error('Failed to add skill');
    }
  };

  const removeSkill = async (name: string) => {
    try {
      await profileApi.removeSkill(name);
      await loadProfile();
    } catch (err: any) {
      toast.error('Failed to remove skill');
    }
  };

  const CATEGORIES = ['frontend', 'backend', 'database', 'devops', 'cloud', 'mobile', 'ai-ml', 'design', 'management', 'testing', 'security', 'blockchain', 'cms', 'other'];

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Profile</h1>

      {/* Upload CV */}
      <div className="card mb-6">
        <h2 className="text-lg font-semibold mb-3">Upload CV</h2>
        <p className="text-dark-400 text-sm mb-4">Upload your existing CV (PDF or DOCX) and we'll extract your data automatically.</p>
        <input ref={fileRef} type="file" accept=".pdf,.docx,.doc" onChange={handleUpload} className="hidden" />
        <button onClick={() => fileRef.current?.click()} disabled={uploading} className="btn-primary flex items-center gap-2">
          <Upload className="w-4 h-4" /> {uploading ? 'Parsing...' : 'Upload CV'}
        </button>
      </div>

      {editData && (
        <>
          {/* Basic Info */}
          <div className="card mb-6">
            <h2 className="text-lg font-semibold mb-4">Basic Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { key: 'fullName', label: 'Full Name' },
                { key: 'email', label: 'Email' },
                { key: 'phone', label: 'Phone' },
                { key: 'location', label: 'Location' },
                { key: 'linkedIn', label: 'LinkedIn URL' },
                { key: 'github', label: 'GitHub URL' },
                { key: 'portfolio', label: 'Portfolio URL' },
              ].map(({ key, label }) => (
                <div key={key}>
                  <label className="block text-sm font-medium text-dark-300 mb-1">{label}</label>
                  <input
                    type="text"
                    value={editData[key] || ''}
                    onChange={e => setEditData({ ...editData, [key]: e.target.value })}
                    className="input-field"
                  />
                </div>
              ))}
            </div>
            <div className="mt-4">
              <label className="block text-sm font-medium text-dark-300 mb-1">Professional Summary</label>
              <textarea
                value={editData.summary}
                onChange={e => setEditData({ ...editData, summary: e.target.value })}
                className="input-field h-24 resize-none"
                placeholder="2-3 sentences about your professional background..."
              />
            </div>
            <div className="mt-4 flex justify-end">
              <button onClick={saveProfile} disabled={saving} className="btn-primary flex items-center gap-2">
                <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </div>

          {/* Skills */}
          <div className="card mb-6">
            <h2 className="text-lg font-semibold mb-4">Skills</h2>
            <div className="flex flex-wrap gap-2 mb-4">
              {(profile?.skills || []).map((skill: any) => (
                <span key={skill.name} className="badge-blue flex items-center gap-1">
                  {skill.name} ({skill.level})
                  <button onClick={() => removeSkill(skill.name)} className="hover:text-red-400">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2 flex-wrap">
              <input
                type="text"
                value={newSkill.name}
                onChange={e => setNewSkill({ ...newSkill, name: e.target.value })}
                placeholder="Skill name"
                className="input-field w-40"
                onKeyDown={e => e.key === 'Enter' && addSkill()}
              />
              <select
                value={newSkill.level}
                onChange={e => setNewSkill({ ...newSkill, level: e.target.value })}
                className="input-field w-36"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
                <option value="expert">Expert</option>
              </select>
              <select
                value={newSkill.category}
                onChange={e => setNewSkill({ ...newSkill, category: e.target.value })}
                className="input-field w-36"
              >
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <button onClick={addSkill} className="btn-primary flex items-center gap-1">
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
          </div>

          {/* Experience (read-only summary) */}
          <div className="card mb-6">
            <h2 className="text-lg font-semibold mb-4">Experience</h2>
            {(profile?.experience || []).length === 0 ? (
              <p className="text-dark-400">No experience entries yet. Upload a CV to auto-extract.</p>
            ) : (
              <div className="space-y-4">
                {(profile?.experience || []).map((exp: any, i: number) => (
                  <div key={i} className="border-b border-dark-800 pb-3 last:border-0">
                    <div className="flex justify-between">
                      <div>
                        <div className="font-medium">{exp.title}</div>
                        <div className="text-sm text-dark-400">{exp.company} {exp.location ? `| ${exp.location}` : ''}</div>
                      </div>
                      <div className="text-sm text-dark-400">{exp.startDate} - {exp.current ? 'Present' : exp.endDate}</div>
                    </div>
                    <ul className="mt-2 space-y-1">
                      {(exp.bullets || []).map((b: string, j: number) => (
                        <li key={j} className="text-sm text-dark-300 pl-4 relative before:content-['•'] before:absolute before:left-0">{b}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Job Preferences */}
          <div className="card mb-6">
            <div className="flex items-center gap-2 mb-4">
              <Briefcase className="w-5 h-5 text-primary-400" />
              <h2 className="text-lg font-semibold">Job Preferences</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-1">Target Roles (comma separated)</label>
                <input
                  type="text"
                  value={(prefsData.targetRoles || []).join(', ')}
                  onChange={e => setPrefsData({ ...prefsData, targetRoles: e.target.value.split(',').map((s: string) => s.trim()).filter(Boolean) })}
                  className="input-field"
                  placeholder="Frontend Developer, React Engineer"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-1">Locations (comma separated)</label>
                <input
                  type="text"
                  value={(prefsData.locations || []).join(', ')}
                  onChange={e => setPrefsData({ ...prefsData, locations: e.target.value.split(',').map((s: string) => s.trim()).filter(Boolean) })}
                  className="input-field"
                  placeholder="New York, London, Remote"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-1">Remote Preference</label>
                <select value={prefsData.remotePreference || 'any'} onChange={e => setPrefsData({ ...prefsData, remotePreference: e.target.value })} className="input-field">
                  <option value="any">Any</option>
                  <option value="remote">Remote Only</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-site</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-1">Job Categories (comma separated)</label>
                <input
                  type="text"
                  value={(prefsData.jobCategories || []).join(', ')}
                  onChange={e => setPrefsData({ ...prefsData, jobCategories: e.target.value.split(',').map((s: string) => s.trim()).filter(Boolean) })}
                  className="input-field"
                  placeholder="frontend, backend, ai-ml, web3, wordpress"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-1">Industries (comma separated)</label>
                <input
                  type="text"
                  value={(prefsData.industries || []).join(', ')}
                  onChange={e => setPrefsData({ ...prefsData, industries: e.target.value.split(',').map((s: string) => s.trim()).filter(Boolean) })}
                  className="input-field"
                  placeholder="Tech, Finance, Healthcare"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-dark-300 mb-1">Must-Have Keywords</label>
                <input
                  type="text"
                  value={(prefsData.mustHaveKeywords || []).join(', ')}
                  onChange={e => setPrefsData({ ...prefsData, mustHaveKeywords: e.target.value.split(',').map((s: string) => s.trim()).filter(Boolean) })}
                  className="input-field"
                  placeholder="React, TypeScript, Node.js"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button onClick={savePreferences} className="btn-primary flex items-center gap-2">
                <Save className="w-4 h-4" /> Save Preferences
              </button>
            </div>
          </div>
        </>
      )}

      {!profile && !uploading && (
        <div className="card text-center py-12">
          <Upload className="w-12 h-12 text-dark-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">No Profile Yet</h3>
          <p className="text-dark-400 mb-4">Upload your CV above to auto-create your profile.</p>
        </div>
      )}
    </div>
  );
}
