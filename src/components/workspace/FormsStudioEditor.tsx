import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  ChevronDown,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  Loader2,
  Palette,
  Paperclip,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { dataService } from '../../services/dataService';
import {
  fetchGoogleFormResponses,
  fetchGoogleFormStructure,
  syncQuestionsToGoogleForm,
} from '../../services/googleWorkspaceService';
import {
  FormQuestionItem,
  FormQuestionType,
  FormStudioContent,
  FormSubmissionItem,
} from '../../types/nexops';

interface FormsStudioEditorProps {
  docId: string;
  title: string;
  documentUrl: string;
  googleFileId?: string | null;
  googleToken: string | null;
  readOnly: boolean;
  actorName: string;
  actorEmail: string;
  onNotify: (
    title: string,
    description: string,
    variant?: 'success' | 'error' | 'warning' | 'info',
  ) => void;
}

const QUESTION_TYPE_LABELS: Record<FormQuestionType, string> = {
  short_answer: 'Short answer',
  paragraph: 'Paragraph',
  multiple_choice: 'Multiple choice',
  checkboxes: 'Checkboxes',
  dropdown: 'Dropdown',
  linear_scale: 'Linear scale / Rating',
  date: 'Date',
  date_time: 'Date & Time',
  file_upload: 'File upload',
};

const FORM_ACCENT_SWATCHES = [
  { label: 'Forms Purple', hex: '#7248B9' },
  { label: 'Deep Navy', hex: '#0F172A' },
  { label: 'Royal Blue', hex: '#0B57D0' },
  { label: 'Emerald', hex: '#0F9D58' },
  { label: 'Amber', hex: '#D97706' },
  { label: 'Crimson', hex: '#DC2626' },
];

interface FormTemplateDef {
  id: string;
  label: string;
  subtitle: string;
  build: (baseTitle: string) => Pick<FormStudioContent, 'title' | 'description' | 'accentColor' | 'questions'>;
}

const FORM_TEMPLATES: FormTemplateDef[] = [
  {
    id: 'blank',
    label: 'Standard Intake Starter',
    subtitle: 'Clean form with name & priority fields',
    build: (baseTitle) => ({
      title: baseTitle || 'Untitled Form',
      description: 'Complete the operational form fields below.',
      accentColor: '#7248B9',
      questions: [
        {
          id: `q-${Date.now()}-1`,
          title: 'Full Name / Department',
          type: 'short_answer',
          required: true,
        },
        {
          id: `q-${Date.now()}-2`,
          title: 'Priority / Category',
          type: 'multiple_choice',
          required: true,
          options: ['Standard', 'High Priority', 'Urgent Escalation'],
        },
      ],
    }),
  },
  {
    id: 'ops_intake',
    label: 'IT & Operations Request Form',
    subtitle: 'Department routing, urgency, access checklist & target date',
    build: () => ({
      title: 'IT & Operations Request Intake',
      description: 'Submit access, hardware, or operational workflow requests for triage.',
      accentColor: '#0F172A',
      questions: [
        {
          id: `q-${Date.now()}-1`,
          title: 'Requester Full Name',
          type: 'short_answer',
          required: true,
        },
        {
          id: `q-${Date.now()}-2`,
          title: 'Requesting Department',
          type: 'dropdown',
          required: true,
          options: ['Engineering', 'Finance', 'Operations', 'Human Resources', 'Legal'],
        },
        {
          id: `q-${Date.now()}-3`,
          title: 'Resources Needed',
          type: 'checkboxes',
          required: true,
          options: ['Workspace Provisioning', 'Hardware / Asset', 'Vendor Approval', 'Security Audit'],
        },
        {
          id: `q-${Date.now()}-4`,
          title: 'Target Completion Date',
          type: 'date',
          required: false,
        },
        {
          id: `q-${Date.now()}-5`,
          title: 'Business Justification',
          type: 'paragraph',
          required: true,
        },
      ],
    }),
  },
  {
    id: 'team_feedback',
    label: 'Employee Pulse & Rating Survey',
    subtitle: '1–5 linear scale ratings, checkboxes & open feedback',
    build: () => ({
      title: 'Quarterly Operations Feedback Survey',
      description: 'Share anonymous or attributed feedback on tooling, workflow clarity, and team support.',
      accentColor: '#0B57D0',
      questions: [
        {
          id: `q-${Date.now()}-1`,
          title: 'Overall satisfaction with current NexOps workflows',
          type: 'linear_scale',
          required: true,
          scaleMin: 1,
          scaleMax: 5,
          scaleMinLabel: 'Needs Improvement',
          scaleMaxLabel: 'Excellent',
        },
        {
          id: `q-${Date.now()}-2`,
          title: 'Which modules do you rely on most?',
          type: 'checkboxes',
          required: false,
          options: ['Requests & Approvals', 'Google Docs Studio', 'Google Sheets Studio', 'Vault & SOPs'],
        },
        {
          id: `q-${Date.now()}-3`,
          title: 'Top recommendation for next quarter',
          type: 'paragraph',
          required: false,
        },
      ],
    }),
  },
  {
    id: 'event_reg',
    label: 'Corporate Event & Workshop Registration',
    subtitle: 'Session track, attendance format & date confirmation',
    build: () => ({
      title: 'Leadership Workshop Registration',
      description: 'Reserve your seat and choose session tracks for the upcoming briefing.',
      accentColor: '#0F9D58',
      questions: [
        {
          id: `q-${Date.now()}-1`,
          title: 'Attendee Name',
          type: 'short_answer',
          required: true,
        },
        {
          id: `q-${Date.now()}-2`,
          title: 'Attendance Format',
          type: 'multiple_choice',
          required: true,
          options: ['In-Person HQ', 'Live Google Meet Stream'],
        },
        {
          id: `q-${Date.now()}-3`,
          title: 'Preferred Session Date',
          type: 'date',
          required: true,
        },
      ],
    }),
  },
];

function createInitialFormContent(title: string): FormStudioContent {
  const starter = FORM_TEMPLATES[0].build(title);
  return {
    ...starter,
    responses: [],
    updatedAt: new Date().toISOString(),
  };
}

export function FormsStudioEditor({
  docId,
  title,
  documentUrl,
  googleFileId,
  googleToken,
  readOnly,
  actorName,
  actorEmail,
  onNotify,
}: FormsStudioEditorProps) {
  const [formState, setFormState] = useState<FormStudioContent>(() =>
    createInitialFormContent(title),
  );
  const [activeTab, setActiveTab] = useState<'questions' | 'preview' | 'responses'>(
    readOnly ? 'preview' : 'questions',
  );
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, string | string[]>>({});
  const [copiedLink, setCopiedLink] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [showTemplatesMenu, setShowTemplatesMenu] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);

  const accentHex = formState.accentColor || '#7248B9';

  useEffect(() => {
    if (readOnly && activeTab === 'questions') {
      setActiveTab('preview');
    }
  }, [readOnly, activeTab]);

  useEffect(() => {
    let active = true;
    const local = dataService.workspaceStudio.loadLocal<FormStudioContent>('forms', docId);
    const initial = local?.questions ? local : createInitialFormContent(title);
    setFormState(initial);
    setPreviewAnswers({});

    void dataService.workspaceStudio
      .fetchCloud<FormStudioContent>('forms', docId)
      .then((cloud) => {
        if (!active || !cloud?.questions) return;
        setFormState(cloud);
      });

    return () => {
      active = false;
    };
  }, [docId, title]);

  const persistForm = useCallback(
    async (next: FormStudioContent) => {
      setSaveState('saving');
      const stamped: FormStudioContent = {
        ...next,
        updatedAt: new Date().toISOString(),
        updatedBy: actorName,
      };
      await dataService.workspaceStudio.save('forms', docId, stamped, actorName);
      setSaveState('saved');
    },
    [actorName, docId],
  );

  const updateForm = (updater: (prev: FormStudioContent) => FormStudioContent) => {
    if (readOnly) return;
    setFormState((prev) => {
      const next = updater(prev);
      void persistForm(next);
      return next;
    });
  };

  const handleAddQuestion = (type: FormQuestionType = 'short_answer') => {
    if (readOnly) return;
    const needsOptions =
      type === 'multiple_choice' || type === 'checkboxes' || type === 'dropdown';
    const newQ: FormQuestionItem = {
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Question ${formState.questions.length + 1}`,
      type,
      required: false,
      options: needsOptions ? ['Option 1', 'Option 2'] : undefined,
      ...(type === 'linear_scale'
        ? { scaleMin: 1, scaleMax: 5, scaleMinLabel: 'Low', scaleMaxLabel: 'High' }
        : {}),
    };
    updateForm((prev) => ({
      ...prev,
      questions: [...prev.questions, newQ],
    }));
  };

  const handleUpdateQuestion = (qId: string, patch: Partial<FormQuestionItem>) => {
    updateForm((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => {
        if (q.id !== qId) return q;
        const merged = { ...q, ...patch };
        const needsOptions =
          merged.type === 'multiple_choice' ||
          merged.type === 'checkboxes' ||
          merged.type === 'dropdown';
        if (needsOptions && (!merged.options || merged.options.length === 0)) {
          merged.options = ['Option 1', 'Option 2'];
        }
        if (merged.type === 'linear_scale') {
          if (merged.scaleMin === undefined) merged.scaleMin = 1;
          if (merged.scaleMax === undefined) merged.scaleMax = 5;
        }
        return merged;
      }),
    }));
  };

  const handleMoveQuestion = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (readOnly || target < 0 || target >= formState.questions.length) return;
    updateForm((prev) => {
      const list = [...prev.questions];
      const [item] = list.splice(index, 1);
      list.splice(target, 0, item);
      return { ...prev, questions: list };
    });
  };

  const handleDuplicateQuestion = (index: number) => {
    if (readOnly) return;
    const source = formState.questions[index];
    if (!source) return;
    const clone: FormQuestionItem = {
      ...source,
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: `${source.title} (Copy)`,
      options: source.options ? [...source.options] : undefined,
    };
    updateForm((prev) => {
      const list = [...prev.questions];
      list.splice(index + 1, 0, clone);
      return { ...prev, questions: list };
    });
  };

  const handleDeleteQuestion = (qId: string) => {
    if (readOnly) return;
    updateForm((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== qId),
    }));
  };

  const handleApplyTemplate = (tpl: FormTemplateDef) => {
    if (readOnly) return;
    const built = tpl.build(title);
    updateForm((prev) => ({
      ...prev,
      title: built.title,
      description: built.description,
      accentColor: built.accentColor,
      questions: built.questions,
    }));
    setShowTemplatesMenu(false);
    setActiveTab('questions');
    onNotify('Form Template Applied', `Loaded "${tpl.label}" questions & theme.`, 'success');
  };

  const handleCopyShareLink = async () => {
    const linkToCopy =
      documentUrl && !documentUrl.startsWith('nexops://')
        ? documentUrl
        : `${window.location.origin}/?workspace=forms&form=${encodeURIComponent(docId)}`;
    try {
      await navigator.clipboard.writeText(linkToCopy);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
      onNotify('Form Link Copied', 'Shareable form URL copied to clipboard.', 'success');
    } catch {
      onNotify('Copy Failed', 'Copy the form link manually from the header.', 'warning');
    }
  };

  const handleSubmitPreviewForm = (e: FormEvent) => {
    e.preventDefault();
    if (readOnly) return;

    for (const q of formState.questions) {
      if (!q.required) continue;
      const ans = previewAnswers[q.id];
      const empty =
        ans === undefined ||
        (typeof ans === 'string' && !ans.trim()) ||
        (Array.isArray(ans) && ans.length === 0);
      if (empty) {
        onNotify('Required Field Missing', `Please answer "${q.title}".`, 'warning');
        return;
      }
    }

    const entry: FormSubmissionItem = {
      id: `resp-${Date.now()}`,
      submittedBy: `${actorName} (${actorEmail})`,
      submittedAt: new Date().toISOString(),
      answers: previewAnswers,
    };
    updateForm((prev) => ({
      ...prev,
      responses: [entry, ...prev.responses],
    }));
    setPreviewAnswers({});
    setActiveTab('responses');
    onNotify('Form Response Recorded', 'Submission saved to Form Responses.', 'success');
  };

  const handleExportResponsesCsv = () => {
    const headers = ['Submitted By', 'Submitted At', ...formState.questions.map((q) => q.title)];
    const rows = formState.responses.map((resp) => [
      resp.submittedBy,
      new Date(resp.submittedAt).toLocaleString(),
      ...formState.questions.map((q) => {
        const val = resp.answers[q.id];
        return Array.isArray(val) ? val.join('; ') : val || '';
      }),
    ]);
    const csv = [headers, ...rows]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = formState.title.replace(/[^a-z0-9_-]+/gi, '_');
    a.download = `${safeName}_responses.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFromGoogleForm = async () => {
    if (!googleFileId || !googleToken) return;
    setSyncingGoogle(true);
    try {
      const res = await fetchGoogleFormStructure(googleFileId);
      updateForm((prev) => ({
        ...prev,
        title: res.title,
        description: res.description,
        questions: res.questions.length > 0 ? res.questions : prev.questions,
      }));
      onNotify(
        'Imported Google Form',
        `Loaded ${res.questions.length} questions from "${res.title}".`,
        'success',
      );
    } catch (err) {
      onNotify(
        'Google Form Import Failed',
        err instanceof Error ? err.message : 'Unable to read Google Form structure.',
        'error',
      );
    } finally {
      setSyncingGoogle(false);
    }
  };

  const handleSyncToGoogleForm = async () => {
    if (!googleFileId || !googleToken || readOnly) return;
    setSyncingGoogle(true);
    try {
      await syncQuestionsToGoogleForm(
        googleFileId,
        formState.title,
        formState.description,
        formState.questions,
      );
      onNotify(
        'Synced to Google Forms',
        'Updated form title, description, and questions on Google Forms.',
        'success',
      );
    } catch (err) {
      onNotify(
        'Google Form Sync Failed',
        err instanceof Error ? err.message : 'Unable to push questions to Google Forms.',
        'error',
      );
    } finally {
      setSyncingGoogle(false);
    }
  };

  const handlePullGoogleResponses = async () => {
    if (!googleFileId || !googleToken) return;
    setSyncingGoogle(true);
    try {
      const remote = await fetchGoogleFormResponses(googleFileId);
      setFormState((prev) => {
        const existingIds = new Set(prev.responses.map((r) => r.id));
        const merged = [...remote.filter((r) => !existingIds.has(r.id)), ...prev.responses];
        const next = { ...prev, responses: merged };
        if (!readOnly) void persistForm(next);
        return next;
      });
      onNotify(
        'Google Responses Refreshed',
        `Loaded ${remote.length} submission(s) from Google Forms API.`,
        'success',
      );
    } catch (err) {
      onNotify(
        'Google Responses Notice',
        err instanceof Error ? err.message : 'Showing locally captured form responses.',
        'info',
      );
    } finally {
      setSyncingGoogle(false);
    }
  };

  return (
    <div className="flex min-w-0 max-w-full flex-col bg-[#F0EBF8]/45 dark:bg-slate-950">
      {/* Forms Top Sub-Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1.5">
          {!readOnly && (
            <button
              type="button"
              onClick={() => setActiveTab('questions')}
              style={activeTab === 'questions' ? { backgroundColor: accentHex } : undefined}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                activeTab === 'questions'
                  ? 'text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>Questions ({formState.questions.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('responses')}
            style={activeTab === 'responses' ? { backgroundColor: accentHex } : undefined}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
              activeTab === 'responses'
                ? 'text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Responses ({formState.responses.length})</span>
          </button>

          {/* Quick Preview Toggle */}
          <button
            type="button"
            onClick={() =>
              setActiveTab((prev) =>
                prev === 'preview' ? (readOnly ? 'preview' : 'questions') : 'preview',
              )
            }
            style={activeTab === 'preview' ? { backgroundColor: accentHex } : undefined}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
              activeTab === 'preview'
                ? 'text-white'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {activeTab === 'preview' && !readOnly ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            <span>{activeTab === 'preview' && !readOnly ? 'Exit Preview' : 'Preview'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!readOnly && (
            <>
              {/* Theme Accent Picker */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowThemePicker((p) => !p);
                    setShowTemplatesMenu(false);
                  }}
                  title="Customize Form Theme Color"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <span
                    className="h-3 w-3 rounded-full border border-white/60 shadow-2xs"
                    style={{ backgroundColor: accentHex }}
                  />
                  <Palette className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Theme</span>
                </button>
                {showThemePicker && (
                  <div className="absolute top-10 right-0 z-30 w-52 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Form Accent Color
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {FORM_ACCENT_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          type="button"
                          onClick={() => {
                            updateForm((prev) => ({ ...prev, accentColor: sw.hex }));
                            setShowThemePicker(false);
                          }}
                          className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                            accentHex === sw.hex
                              ? 'border-slate-900 bg-slate-100 text-slate-900 dark:border-slate-200 dark:bg-slate-800 dark:text-slate-100'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: sw.hex }}
                          />
                          <span className="truncate">{sw.label.split(' ')[0]}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Templates Picker */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowTemplatesMenu((p) => !p);
                    setShowThemePicker(false);
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0F172A] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  <Sparkles className="h-3.5 w-3.5" style={{ color: accentHex }} />
                  <span>Templates</span>
                  <ChevronDown className="h-3 w-3 opacity-70" />
                </button>
                {showTemplatesMenu && (
                  <div className="absolute top-10 right-0 z-30 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Form Starter Templates
                    </p>
                    <div className="mt-1 space-y-1">
                      {FORM_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleApplyTemplate(tpl)}
                          className="w-full rounded-lg px-2.5 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {tpl.label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {tpl.subtitle}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {copiedLink ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" style={{ color: accentHex }} />
            )}
            <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
          </button>

          {googleFileId && googleToken && !readOnly && (
            <>
              <button
                type="button"
                disabled={syncingGoogle}
                onClick={() => void handleImportFromGoogleForm()}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-violet-200 bg-white px-2.5 text-[11px] font-semibold text-[#7248B9] hover:bg-violet-50 disabled:opacity-60 dark:border-violet-900/60 dark:bg-slate-800 dark:text-violet-300 dark:hover:bg-violet-950/50"
              >
                {syncingGoogle ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CloudDownload className="h-3.5 w-3.5" />
                )}
                <span>Pull</span>
              </button>
              <button
                type="button"
                disabled={syncingGoogle}
                onClick={() => void handleSyncToGoogleForm()}
                style={{ backgroundColor: accentHex }}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                <span>Sync</span>
              </button>
            </>
          )}

          {!readOnly && (
            <button
              type="button"
              onClick={() => void persistForm(formState)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              {saveState === 'saving' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Save className="h-3 w-3" />
              )}
              <span>{saveState === 'saving' ? 'Saving...' : 'Saved'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Forms Body */}
      <div className="max-h-[620px] overflow-y-auto p-4 sm:p-6">
        <div className="mx-auto max-w-3xl space-y-4">
          {/* 1. QUESTIONS BUILDER */}
          {activeTab === 'questions' && !readOnly && (
            <>
              {/* Header Card */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                <div className="h-2.5" style={{ backgroundColor: accentHex }} />
                <div className="space-y-2.5 p-5">
                  <input
                    type="text"
                    value={formState.title}
                    onChange={(e) =>
                      updateForm((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="Form Title"
                    className="w-full border-b border-transparent bg-transparent pb-1 text-xl font-bold text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-[#0F172A] focus:outline-none dark:text-slate-100 dark:caret-slate-50 dark:placeholder:text-slate-400"
                  />
                  <textarea
                    rows={2}
                    value={formState.description}
                    onChange={(e) =>
                      updateForm((prev) => ({ ...prev, description: e.target.value }))
                    }
                    placeholder="Form description or instructions..."
                    className="w-full resize-none border-b border-transparent bg-transparent text-xs text-slate-600 caret-slate-900 placeholder:text-slate-500 focus:border-[#0F172A] focus:outline-none dark:text-slate-300 dark:caret-slate-50 dark:placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* Questions List */}
              {formState.questions.map((q, index) => {
                const hasOptions =
                  q.type === 'multiple_choice' ||
                  q.type === 'checkboxes' ||
                  q.type === 'dropdown';
                const scaleMin = q.scaleMin ?? 1;
                const scaleMax = q.scaleMax ?? 5;
                return (
                  <div
                    key={q.id}
                    style={{ borderLeftColor: accentHex }}
                    className="space-y-3 rounded-xl border border-slate-200 border-l-4 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <input
                        type="text"
                        value={q.title}
                        onChange={(e) => handleUpdateQuestion(q.id, { title: e.target.value })}
                        placeholder="Question text"
                        className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-[#0F172A] focus:bg-white focus:outline-none sm:col-span-8 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:focus:border-indigo-400 dark:focus:bg-slate-950"
                      />
                      <select
                        aria-label="Question type"
                        value={q.type}
                        onChange={(e) =>
                          handleUpdateQuestion(q.id, {
                            type: e.target.value as FormQuestionType,
                          })
                        }
                        className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#0F172A] focus:outline-none sm:col-span-4 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {(Object.keys(QUESTION_TYPE_LABELS) as FormQuestionType[]).map((t) => (
                          <option key={t} value={t}>
                            {QUESTION_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </div>

                    {hasOptions ? (
                      <div className="space-y-2 pl-1">
                        {(q.options ?? []).map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">
                              {q.type === 'dropdown'
                                ? `${optIdx + 1}.`
                                : q.type === 'checkboxes'
                                  ? '☐'
                                  : '○'}
                            </span>
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const nextOpts = [...(q.options ?? [])];
                                nextOpts[optIdx] = e.target.value;
                                handleUpdateQuestion(q.id, { options: nextOpts });
                              }}
                              className="h-8 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50"
                            />
                            {(q.options?.length ?? 0) > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextOpts = (q.options ?? []).filter((_, i) => i !== optIdx);
                                  handleUpdateQuestion(q.id, { options: nextOpts });
                                }}
                                className="rounded p-1 text-slate-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateQuestion(q.id, {
                              options: [
                                ...(q.options ?? []),
                                `Option ${(q.options?.length ?? 0) + 1}`,
                              ],
                            })
                          }
                          style={{ color: accentHex }}
                          className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add option</span>
                        </button>
                      </div>
                    ) : q.type === 'linear_scale' ? (
                      <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/60">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                            Scale Range:
                          </span>
                          <select
                            aria-label="Scale minimum"
                            value={scaleMin}
                            onChange={(e) =>
                              handleUpdateQuestion(q.id, { scaleMin: Number(e.target.value) })
                            }
                            className="h-7 rounded border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            <option value={0}>0</option>
                            <option value={1}>1</option>
                          </select>
                          <span className="text-slate-500">to</span>
                          <select
                            aria-label="Scale maximum"
                            value={scaleMax}
                            onChange={(e) =>
                              handleUpdateQuestion(q.id, { scaleMax: Number(e.target.value) })
                            }
                            className="h-7 rounded border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            {[3, 4, 5, 7, 10].map((v) => (
                              <option key={v} value={v}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            value={q.scaleMinLabel ?? ''}
                            onChange={(e) =>
                              handleUpdateQuestion(q.id, { scaleMinLabel: e.target.value })
                            }
                            placeholder={`Label for ${scaleMin} (optional)`}
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400"
                          />
                          <input
                            type="text"
                            value={q.scaleMaxLabel ?? ''}
                            onChange={(e) =>
                              handleUpdateQuestion(q.id, { scaleMaxLabel: e.target.value })
                            }
                            placeholder={`Label for ${scaleMax} (optional)`}
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-400">
                        {q.type === 'short_answer' && 'Short-answer text response field'}
                        {q.type === 'paragraph' && 'Long-answer paragraph text area'}
                        {q.type === 'date' && 'Calendar Date picker (YYYY-MM-DD)'}
                        {q.type === 'date_time' && 'Date & Time selector input'}
                        {q.type === 'file_upload' &&
                          'File attachment upload field (PDF, Doc, Sheet, Image)'}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveQuestion(index, -1)}
                          disabled={index === 0}
                          title="Move Up"
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveQuestion(index, 1)}
                          disabled={index === formState.questions.length - 1}
                          title="Move Down"
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateQuestion(index)}
                          title="Duplicate Question"
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          title="Delete Question"
                          className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={q.required}
                          onChange={(e) =>
                            handleUpdateQuestion(q.id, { required: e.target.checked })
                          }
                          style={{ accentColor: accentHex }}
                          className="h-4 w-4"
                        />
                        <span>Required</span>
                      </label>
                    </div>
                  </div>
                );
              })}

              {/* Add Question Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => handleAddQuestion('short_answer')}
                  style={{ backgroundColor: accentHex }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Question</span>
                </button>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['paragraph', '+ Paragraph'],
                      ['multiple_choice', '+ Choice'],
                      ['checkboxes', '+ Checkboxes'],
                      ['dropdown', '+ Dropdown'],
                      ['linear_scale', '+ Rating'],
                      ['date', '+ Date'],
                    ] as [FormQuestionType, string][]
                  ).map(([t, label]) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleAddQuestion(t)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* 2. LIVE FORM PREVIEW */}
          {activeTab === 'preview' && (
            <form onSubmit={handleSubmitPreviewForm} className="space-y-4">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                <div className="h-2.5" style={{ backgroundColor: accentHex }} />
                <div className="p-5">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                    {formState.title}
                  </h2>
                  {formState.description && (
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {formState.description}
                    </p>
                  )}
                </div>
              </div>

              {formState.questions.map((q) => {
                const value = previewAnswers[q.id];
                const minVal = q.scaleMin ?? 1;
                const maxVal = q.scaleMax ?? 5;
                const scalePoints = Array.from(
                  { length: Math.max(2, maxVal - minVal + 1) },
                  (_, i) => String(minVal + i),
                );
                return (
                  <div
                    key={q.id}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <label className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {q.title}
                      {q.required && <span className="ml-1 text-rose-600 dark:text-rose-400">*</span>}
                    </label>

                    {q.type === 'short_answer' && (
                      <input
                        type="text"
                        disabled={readOnly}
                        value={typeof value === 'string' ? value : ''}
                        onChange={(e) =>
                          setPreviewAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Your answer"
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-[#0F172A] focus:outline-none disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:disabled:bg-slate-900"
                      />
                    )}

                    {q.type === 'paragraph' && (
                      <textarea
                        rows={3}
                        disabled={readOnly}
                        value={typeof value === 'string' ? value : ''}
                        onChange={(e) =>
                          setPreviewAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Your detailed response"
                        className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 caret-slate-900 placeholder:text-slate-500 focus:border-[#0F172A] focus:outline-none disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50 dark:placeholder:text-slate-400 dark:disabled:bg-slate-900"
                      />
                    )}

                    {q.type === 'multiple_choice' && (
                      <div className="space-y-1.5">
                        {(q.options ?? []).map((opt, optIdx) => (
                          <label
                            key={`${q.id}-mc-${optIdx}-${opt}`}
                            className="flex cursor-pointer items-center gap-2 text-xs text-slate-800 dark:text-slate-200"
                          >
                            <input
                              type="radio"
                              name={q.id}
                              disabled={readOnly}
                              checked={value === opt}
                              onChange={() =>
                                setPreviewAnswers((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              style={{ accentColor: accentHex }}
                              className="h-4 w-4"
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                    )}

                    {q.type === 'checkboxes' && (
                      <div className="space-y-1.5">
                        {(q.options ?? []).map((opt, optIdx) => {
                          const arr = Array.isArray(value) ? value : [];
                          const checked = arr.includes(opt);
                          return (
                            <label
                              key={`${q.id}-cb-${optIdx}-${opt}`}
                              className="flex cursor-pointer items-center gap-2 text-xs text-slate-800 dark:text-slate-200"
                            >
                              <input
                                type="checkbox"
                                disabled={readOnly}
                                checked={checked}
                                onChange={() => {
                                  const next = checked
                                    ? arr.filter((x) => x !== opt)
                                    : [...arr, opt];
                                  setPreviewAnswers((prev) => ({ ...prev, [q.id]: next }));
                                }}
                                style={{ accentColor: accentHex }}
                                className="h-4 w-4"
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {q.type === 'dropdown' && (
                      <select
                        disabled={readOnly}
                        value={typeof value === 'string' ? value : ''}
                        onChange={(e) =>
                          setPreviewAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        <option value="">Choose...</option>
                        {(q.options ?? []).map((opt, optIdx) => (
                          <option key={`${q.id}-dd-${optIdx}-${opt}`} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    )}

                    {q.type === 'linear_scale' && (
                      <div className="space-y-2 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {scalePoints.map((pt) => {
                            const selected = value === pt;
                            return (
                              <button
                                key={pt}
                                type="button"
                                disabled={readOnly}
                                onClick={() =>
                                  setPreviewAnswers((prev) => ({ ...prev, [q.id]: pt }))
                                }
                                style={
                                  selected
                                    ? { backgroundColor: accentHex, borderColor: accentHex }
                                    : undefined
                                }
                                className={`flex h-9 min-w-[38px] items-center justify-center rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                                  selected
                                    ? 'text-white'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                                }`}
                              >
                                {pt}
                              </button>
                            );
                          })}
                        </div>
                        {(q.scaleMinLabel || q.scaleMaxLabel) && (
                          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            <span>{q.scaleMinLabel}</span>
                            <span>{q.scaleMaxLabel}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {q.type === 'date' && (
                      <input
                        type="date"
                        disabled={readOnly}
                        value={typeof value === 'string' ? value : ''}
                        onChange={(e) =>
                          setPreviewAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 caret-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50"
                      />
                    )}

                    {q.type === 'date_time' && (
                      <input
                        type="datetime-local"
                        disabled={readOnly}
                        value={typeof value === 'string' ? value : ''}
                        onChange={(e) =>
                          setPreviewAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 caret-slate-900 focus:border-[#0F172A] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 dark:caret-slate-50"
                      />
                    )}

                    {q.type === 'file_upload' && (
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                        <Paperclip className="h-3.5 w-3.5" style={{ color: accentHex }} />
                        <span>
                          {typeof value === 'string' && value ? value : 'Select file to attach'}
                        </span>
                        <input
                          type="file"
                          disabled={readOnly}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              setPreviewAnswers((prev) => ({
                                ...prev,
                                [q.id]: `${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB)`,
                              }));
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                );
              })}

              {!readOnly && (
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setPreviewAnswers({})}
                    style={{ color: accentHex }}
                    className="text-xs font-semibold hover:underline"
                  >
                    Clear form
                  </button>
                  <button
                    type="submit"
                    style={{ backgroundColor: accentHex }}
                    className="inline-flex h-10 items-center gap-2 rounded-lg px-5 text-xs font-semibold text-white hover:opacity-90"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Submit Response</span>
                  </button>
                </div>
              )}
            </form>
          )}

          {/* 3. RESPONSES SUMMARY & CSV EXPORT */}
          {activeTab === 'responses' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {formState.responses.length} Response
                    {formState.responses.length === 1 ? '' : 's'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Summary breakdown &amp; submissions for {formState.title}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {googleFileId && googleToken && (
                    <button
                      type="button"
                      disabled={syncingGoogle}
                      onClick={() => void handlePullGoogleResponses()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 text-xs font-semibold text-[#7248B9] hover:bg-violet-100 dark:border-violet-900/60 dark:bg-violet-950/60 dark:text-violet-300 dark:hover:bg-violet-950"
                    >
                      {syncingGoogle ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CloudDownload className="h-3.5 w-3.5" />
                      )}
                      <span>Refresh Google Responses</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportResponsesCsv}
                    disabled={formState.responses.length === 0}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              {formState.responses.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                  No responses captured yet. Switch to Preview to submit or test responses.
                </div>
              ) : (
                <>
                  {/* Per-Question Response Summary Cards */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {formState.questions.map((q) => {
                      const answeredValues = formState.responses
                        .map((r) => r.answers[q.id])
                        .filter(
                          (v) =>
                            v !== undefined &&
                            (Array.isArray(v) ? v.length > 0 : String(v).trim() !== ''),
                        );

                      const counts = new Map<string, number>();
                      answeredValues.forEach((v) => {
                        if (Array.isArray(v)) {
                          v.forEach((item) => counts.set(item, (counts.get(item) || 0) + 1));
                        } else {
                          counts.set(v, (counts.get(v) || 0) + 1);
                        }
                      });

                      const numericVals =
                        q.type === 'linear_scale'
                          ? answeredValues
                              .map((v) => Number(Array.isArray(v) ? v[0] : v))
                              .filter((n) => Number.isFinite(n))
                          : [];
                      const avgScore =
                        numericVals.length > 0
                          ? (
                              numericVals.reduce((acc, n) => acc + n, 0) / numericVals.length
                            ).toFixed(2)
                          : null;

                      return (
                        <div
                          key={q.id}
                          className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {q.title}
                            </h4>
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {answeredValues.length} answer{answeredValues.length === 1 ? '' : 's'}
                            </span>
                          </div>

                          {avgScore !== null && (
                            <p className="mt-1 text-xs font-semibold" style={{ color: accentHex }}>
                              Average Rating: {avgScore} / {q.scaleMax ?? 5}
                            </p>
                          )}

                          {counts.size > 0 &&
                          (q.type === 'multiple_choice' ||
                            q.type === 'checkboxes' ||
                            q.type === 'dropdown' ||
                            q.type === 'linear_scale') ? (
                            <div className="mt-2.5 space-y-1.5">
                              {Array.from(counts.entries()).map(([opt, count], optIdx) => {
                                const pct = Math.round(
                                  (count / Math.max(1, formState.responses.length)) * 100,
                                );
                                return (
                                  <div key={`${q.id}-stat-${optIdx}-${opt}`} className="space-y-0.5 text-[11px]">
                                    <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                                      <span className="truncate font-medium">{opt}</span>
                                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                        {count} ({pct}%)
                                      </span>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                      <div
                                        className="h-full rounded-full"
                                        style={{ width: `${pct}%`, backgroundColor: accentHex }}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="mt-2 space-y-1">
                              {answeredValues.slice(0, 3).map((val, idx) => (
                                <p
                                  key={idx}
                                  className="truncate rounded bg-slate-50 px-2 py-1 text-[11px] text-slate-700 dark:bg-slate-950 dark:text-slate-300"
                                >
                                  {Array.isArray(val) ? val.join(', ') : val}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Individual Submissions Table */}
                  <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                        <tr>
                          <th className="px-4 py-2.5">Submitted By</th>
                          <th className="px-4 py-2.5">Timestamp</th>
                          {formState.questions.map((q) => (
                            <th key={q.id} className="px-4 py-2.5">
                              {q.title}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {formState.responses.map((resp) => (
                          <tr key={resp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-100">
                              {resp.submittedBy}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {new Date(resp.submittedAt).toLocaleString()}
                            </td>
                            {formState.questions.map((q) => {
                              const ans = resp.answers[q.id];
                              const formatted = Array.isArray(ans) ? ans.join(', ') : ans || '—';
                              return (
                                <td
                                  key={q.id}
                                  className="px-4 py-2.5 text-slate-700 dark:text-slate-300"
                                >
                                  {formatted}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
