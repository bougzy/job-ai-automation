import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { cvApi, chatApi } from '../services/api';
import toast from 'react-hot-toast';
import { Save, Download, Shield, Send, RefreshCw, MessageSquare } from 'lucide-react';

export default function CVEditorPage() {
  const { id } = useParams<{ id: string }>();
  const [cv, setCv] = useState<any>(null);
  const [atsScore, setAtsScore] = useState<any>(null);
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [prompting, setPrompting] = useState(false);
  const [activeTab, setActiveTab] = useState<'edit' | 'preview' | 'score'>('edit');

  useEffect(() => {
    if (id) loadCV();
  }, [id]);

  const loadCV = async () => {
    try {
      const { data } = await cvApi.get(id!);
      setCv(data.cv);
      setAtsScore(data.cv.atsScore);
      loadPreview();
    } catch {
      toast.error('Failed to load CV');
    } finally {
      setLoading(false);
    }
  };

  const loadPreview = async () => {
    try {
      const { data } = await cvApi.previewHTML(id!);
      setPreviewHtml(data);
    } catch { /* preview may fail */ }
  };

  const save = async () => {
    setSaving(true);
    try {
      await cvApi.update(id!, cv.structuredData);
      toast.success('CV saved');
      loadCV();
    } catch (err: any) {
      toast.error('Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const sendPrompt = async () => {
    if (!prompt.trim()) return;
    setPrompting(true);
    try {
      const { data } = await cvApi.updateFromPrompt(id!, prompt);
      setCv(data.cv);
      setAtsScore(data.cv.atsScore);
      setPrompt('');
      loadPreview();
      toast.success('CV updated from your instructions');
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update');
    } finally {
      setPrompting(false);
    }
  };

  const validate = async () => {
    try {
      const { data } = await cvApi.validate(id!);
      setAtsScore(data.score);
      setActiveTab('score');
    } catch {
      toast.error('Validation failed');
    }
  };

  const downloadPDF = async () => {
    try {
      const { data } = await cvApi.downloadPDF(id!);
      const url = window.URL.createObjectURL(new Blob([data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${cv?.name || 'cv'}.pdf`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('PDF generation failed');
    }
  };

  const updateField = (path: string, value: any) => {
    const newData = { ...cv.structuredData };
    const keys = path.split('.');
    let obj: any = newData;
    for (let i = 0; i < keys.length - 1; i++) {
      obj = obj[keys[i]];
    }
    obj[keys[keys.length - 1]] = value;
    setCv({ ...cv, structuredData: newData });
  };

  if (loading) return <div className="text-center py-12 text-dark-400">Loading...</div>;
  if (!cv) return <div className="text-center py-12 text-red-400">CV not found</div>;

  const sd = cv.structuredData;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{cv.name}</h1>
          <span className="text-sm text-dark-400">Version {cv.version} | Template: {cv.template}</span>
        </div>
        <div className="flex gap-2">
          <button onClick={validate} className="btn-secondary flex items-center gap-1">
            <Shield className="w-4 h-4" /> Validate ATS
          </button>
          <button onClick={save} disabled={saving} className="btn-secondary flex items-center gap-1">
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save'}
          </button>
          <button onClick={downloadPDF} className="btn-primary flex items-center gap-1">
            <Download className="w-4 h-4" /> Download PDF
          </button>
        </div>
      </div>

      {/* AI Prompt Bar */}
      <div className="card mb-6">
        <div className="flex items-center gap-2 mb-2">
          <MessageSquare className="w-4 h-4 text-primary-400" />
          <span className="text-sm font-medium">AI Edit - Tell the AI what to change</span>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            className="input-field flex-1"
            placeholder='e.g., "Add Python to my skills", "Rewrite my summary for a senior role", "Remove the project section"'
            onKeyDown={e => e.key === 'Enter' && sendPrompt()}
          />
          <button onClick={sendPrompt} disabled={prompting} className="btn-primary flex items-center gap-1">
            <Send className="w-4 h-4" /> {prompting ? 'Updating...' : 'Apply'}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-4 border-b border-dark-700">
        {(['edit', 'preview', 'score'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab
                ? 'border-primary-500 text-primary-400'
                : 'border-transparent text-dark-400 hover:text-dark-200'
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {/* Edit Tab */}
      {activeTab === 'edit' && (
        <div className="space-y-6">
          {/* Contact */}
          <div className="card">
            <h3 className="font-semibold mb-3">Contact Information</h3>
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(sd.contactInfo || {}).map(([key, val]) => (
                <div key={key}>
                  <label className="block text-xs text-dark-400 mb-1">{key}</label>
                  <input
                    type="text"
                    value={(val as string) || ''}
                    onChange={e => updateField(`contactInfo.${key}`, e.target.value)}
                    className="input-field text-sm"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Summary */}
          <div className="card">
            <h3 className="font-semibold mb-3">Professional Summary</h3>
            <textarea
              value={sd.summary || ''}
              onChange={e => updateField('summary', e.target.value)}
              className="input-field h-24 resize-none"
            />
          </div>

          {/* Skills */}
          <div className="card">
            <h3 className="font-semibold mb-3">Skills ({sd.skills?.length || 0})</h3>
            <div className="flex flex-wrap gap-2">
              {(sd.skills || []).map((s: any, i: number) => (
                <span key={i} className="badge-blue">{s.name} ({s.category})</span>
              ))}
            </div>
            <p className="text-xs text-dark-400 mt-2">Use the AI prompt bar above to add or remove skills.</p>
          </div>

          {/* Experience */}
          <div className="card">
            <h3 className="font-semibold mb-3">Experience ({sd.experience?.length || 0})</h3>
            {(sd.experience || []).map((exp: any, i: number) => (
              <div key={i} className="mb-4 p-3 bg-dark-800 rounded-lg">
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <input value={exp.title} onChange={e => {
                    const updated = [...sd.experience];
                    updated[i] = { ...updated[i], title: e.target.value };
                    updateField('experience', updated);
                  }} className="input-field text-sm" placeholder="Title" />
                  <input value={exp.company} onChange={e => {
                    const updated = [...sd.experience];
                    updated[i] = { ...updated[i], company: e.target.value };
                    updateField('experience', updated);
                  }} className="input-field text-sm" placeholder="Company" />
                </div>
                <div className="space-y-1">
                  {(exp.bullets || []).map((b: string, j: number) => (
                    <input key={j} value={b} onChange={e => {
                      const updated = [...sd.experience];
                      const bullets = [...updated[i].bullets];
                      bullets[j] = e.target.value;
                      updated[i] = { ...updated[i], bullets };
                      updateField('experience', updated);
                    }} className="input-field text-sm" />
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Education */}
          <div className="card">
            <h3 className="font-semibold mb-3">Education ({sd.education?.length || 0})</h3>
            {(sd.education || []).map((edu: any, i: number) => (
              <div key={i} className="mb-3 p-3 bg-dark-800 rounded-lg">
                <div className="grid grid-cols-3 gap-2">
                  <input value={edu.degree} onChange={e => {
                    const updated = [...sd.education];
                    updated[i] = { ...updated[i], degree: e.target.value };
                    updateField('education', updated);
                  }} className="input-field text-sm" placeholder="Degree" />
                  <input value={edu.field} onChange={e => {
                    const updated = [...sd.education];
                    updated[i] = { ...updated[i], field: e.target.value };
                    updateField('education', updated);
                  }} className="input-field text-sm" placeholder="Field" />
                  <input value={edu.institution} onChange={e => {
                    const updated = [...sd.education];
                    updated[i] = { ...updated[i], institution: e.target.value };
                    updateField('education', updated);
                  }} className="input-field text-sm" placeholder="Institution" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preview Tab */}
      {activeTab === 'preview' && (
        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold">CV Preview</h3>
            <button onClick={loadPreview} className="btn-secondary text-sm flex items-center gap-1">
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>
          <div className="bg-white rounded-lg p-2 overflow-auto max-h-[800px]">
            <iframe
              srcDoc={previewHtml}
              className="w-full min-h-[700px] border-0"
              title="CV Preview"
            />
          </div>
        </div>
      )}

      {/* Score Tab */}
      {activeTab === 'score' && atsScore && (
        <div className="card">
          <h3 className="font-semibold mb-4">ATS Compliance Score</h3>
          <div className="text-center mb-6">
            <div className={`text-5xl font-bold ${
              atsScore.overall >= 80 ? 'text-green-400' :
              atsScore.overall >= 60 ? 'text-yellow-400' : 'text-red-400'
            }`}>
              {atsScore.overall}
            </div>
            <div className="text-dark-400">out of 100</div>
          </div>

          <div className="grid grid-cols-5 gap-4 mb-6">
            {Object.entries(atsScore.breakdown || {}).map(([key, val]) => (
              <div key={key} className="text-center">
                <div className="text-lg font-bold">{val as number}</div>
                <div className="text-xs text-dark-400">{key.replace(/([A-Z])/g, ' $1').trim()}</div>
              </div>
            ))}
          </div>

          {atsScore.issues?.length > 0 && (
            <div className="mb-4">
              <h4 className="font-medium mb-2">Issues</h4>
              <div className="space-y-2">
                {atsScore.issues.map((issue: any, i: number) => (
                  <div key={i} className={`p-3 rounded-lg border ${
                    issue.severity === 'error' ? 'bg-red-900/20 border-red-800' :
                    issue.severity === 'warning' ? 'bg-yellow-900/20 border-yellow-800' :
                    'bg-blue-900/20 border-blue-800'
                  }`}>
                    <div className="text-sm font-medium">{issue.message}</div>
                    {issue.fix && <div className="text-xs text-dark-400 mt-1">{issue.fix}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {atsScore.suggestions?.length > 0 && (
            <div>
              <h4 className="font-medium mb-2">Suggestions</h4>
              <ul className="space-y-1">
                {atsScore.suggestions.map((s: string, i: number) => (
                  <li key={i} className="text-sm text-dark-300">{s}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
