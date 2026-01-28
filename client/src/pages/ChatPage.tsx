import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { chatApi } from '../services/api';
import toast from 'react-hot-toast';
import { Send, Plus, MessageSquare, Bot, User, FileText, Briefcase, GraduationCap } from 'lucide-react';
import dayjs from 'dayjs';

export default function ChatPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [sessions, setSessions] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [currentSession, setCurrentSession] = useState<string | null>(sessionId || null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadSessions();
  }, []);

  useEffect(() => {
    if (currentSession) loadSession(currentSession);
  }, [currentSession]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadSessions = async () => {
    try {
      const { data } = await chatApi.listSessions();
      setSessions(data.sessions);
    } catch { /* ok */ }
  };

  const loadSession = async (id: string) => {
    try {
      const { data } = await chatApi.getSession(id);
      setMessages(data.session.messages);
    } catch {
      toast.error('Failed to load chat');
    }
  };

  const createSession = async (type: string) => {
    try {
      const { data } = await chatApi.createSession({ contextType: type });
      setCurrentSession(data.session.id);
      navigate(`/chat/${data.session.id}`);
      loadSessions();
      setMessages([]);
    } catch (err: any) {
      toast.error('Failed to create session');
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || !currentSession) return;

    const userMsg = { role: 'user', content: input, timestamp: new Date().toISOString() };
    setMessages(prev => [...prev, userMsg]);
    const msg = input;
    setInput('');
    setSending(true);

    try {
      const { data } = await chatApi.sendMessage(currentSession, msg);
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: data.reply,
        timestamp: new Date().toISOString(),
        metadata: { action: data.action },
      }]);

      if (data.action === 'cv_modified') {
        toast.success('CV was updated based on your request');
      }
    } catch (err: any) {
      toast.error('Failed to get response');
    } finally {
      setSending(false);
    }
  };

  const contextIcons: Record<string, any> = {
    cv_refinement: FileText,
    job_discussion: Briefcase,
    interview_prep: GraduationCap,
    general: MessageSquare,
  };

  return (
    <div className="flex gap-6 h-[calc(100vh-120px)]">
      {/* Sessions sidebar */}
      <div className="w-64 flex-shrink-0 space-y-2">
        <h2 className="text-lg font-semibold mb-3">Chat Sessions</h2>
        <div className="space-y-1 mb-4">
          {[
            { type: 'cv_refinement', label: 'CV Refinement', icon: FileText },
            { type: 'job_discussion', label: 'Job Discussion', icon: Briefcase },
            { type: 'interview_prep', label: 'Interview Prep', icon: GraduationCap },
            { type: 'general', label: 'General Help', icon: MessageSquare },
          ].map(({ type, label, icon: Icon }) => (
            <button
              key={type}
              onClick={() => createSession(type)}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-dark-300 hover:bg-dark-800 rounded-lg transition-colors"
            >
              <Plus className="w-3 h-3" />
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="border-t border-dark-700 pt-2 space-y-1 overflow-auto max-h-[400px]">
          {sessions.map(s => {
            const CtxIcon = contextIcons[s.context?.type] || MessageSquare;
            return (
              <button
                key={s._id}
                onClick={() => { setCurrentSession(s._id); navigate(`/chat/${s._id}`); }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
                  currentSession === s._id ? 'bg-primary-600/20 text-primary-400' : 'text-dark-300 hover:bg-dark-800'
                }`}
              >
                <CtxIcon className="w-4 h-4 flex-shrink-0" />
                <span className="truncate">{s.context?.type?.replace('_', ' ') || 'Chat'}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 flex flex-col card">
        {!currentSession ? (
          <div className="flex-1 flex items-center justify-center text-dark-400">
            <div className="text-center">
              <Bot className="w-16 h-16 mx-auto mb-4 text-dark-600" />
              <h3 className="text-lg font-semibold text-dark-300">AI Career Assistant</h3>
              <p className="mt-2 max-w-md">
                Start a chat session to refine your CV, discuss job opportunities,
                prepare for interviews, or get career advice.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Messages */}
            <div className="flex-1 overflow-auto p-4 space-y-4">
              {messages.map((msg, i) => (
                <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {msg.role === 'assistant' && (
                    <div className="w-8 h-8 rounded-full bg-primary-600 flex items-center justify-center flex-shrink-0">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}
                  <div className={`max-w-[70%] rounded-lg px-4 py-3 ${
                    msg.role === 'user'
                      ? 'bg-primary-600 text-white'
                      : 'bg-dark-800 text-dark-100'
                  }`}>
                    <div className="whitespace-pre-wrap text-sm">{msg.content}</div>
                    <div className="text-xs mt-1 opacity-50">
                      {dayjs(msg.timestamp).format('h:mm A')}
                      {msg.metadata?.action && (
                        <span className="ml-2 text-primary-300">[{msg.metadata.action}]</span>
                      )}
                    </div>
                  </div>
                  {msg.role === 'user' && (
                    <div className="w-8 h-8 rounded-full bg-dark-600 flex items-center justify-center flex-shrink-0">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="p-4 border-t border-dark-700">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                  className="input-field flex-1"
                  placeholder="Type your message... (e.g., 'Add React to my skills', 'Rewrite my summary')"
                  disabled={sending}
                />
                <button onClick={sendMessage} disabled={sending || !input.trim()} className="btn-primary flex items-center gap-1">
                  <Send className="w-4 h-4" /> {sending ? '...' : 'Send'}
                </button>
              </div>
              <div className="text-xs text-dark-500 mt-2">
                AI will never invent skills or experience. It can only reorganize, rephrase, and emphasize your existing data.
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
