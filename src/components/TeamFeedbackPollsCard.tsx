import { BarChart3, CheckCircle2, ChevronDown, ChevronUp, Loader2, Plus, Trash2, X } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { TeamPoll } from '../types/nexops';

interface TeamFeedbackPollsCardProps {
  polls: TeamPoll[];
  voterKey: string;
  canManagePolls?: boolean;
  onSubmitVote: (pollId: string, optionId: string) => Promise<void> | void;
  onCreatePoll?: (payload: { question: string; subtitle?: string; options: string[] }) => void;
  onDeletePoll?: (pollId: string) => void;
}

export function TeamFeedbackPollsCard({
  polls,
  voterKey,
  canManagePolls = false,
  onSubmitVote,
  onCreatePoll,
  onDeletePoll,
}: TeamFeedbackPollsCardProps) {
  const activePolls = useMemo(() => polls.filter((p) => p.active !== false), [polls]);
  const [expanded, setExpanded] = useState(true);
  const [activePollId, setActivePollId] = useState<string>(() => activePolls[0]?.id ?? '');
  const [selectedOptionId, setSelectedOptionId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [justSubmittedPollId, setJustSubmittedPollId] = useState<string | null>(null);

  // Super Admin Create Poll Modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [draftQuestion, setDraftQuestion] = useState('');
  const [draftSubtitle, setDraftSubtitle] = useState('Voice your opinion on current initiatives');
  const [draftOptions, setDraftOptions] = useState<string[]>(['', '', '']);
  const [draftError, setDraftError] = useState<string | null>(null);

  const currentPoll = useMemo(() => {
    if (activePolls.length === 0) return null;
    return activePolls.find((p) => p.id === activePollId) ?? activePolls[0];
  }, [activePolls, activePollId]);

  const normalizedVoter = voterKey.trim().toLowerCase();
  const recordedOptionId = currentPoll && normalizedVoter ? currentPoll.votesByUser[normalizedVoter] ?? '' : '';
  const hasVoted = Boolean(recordedOptionId);

  useEffect(() => {
    if (!currentPoll) {
      setSelectedOptionId('');
      return;
    }
    if (currentPoll.id !== activePollId) {
      setActivePollId(currentPoll.id);
    }
  }, [activePollId, currentPoll]);

  useEffect(() => {
    if (!currentPoll) {
      setSelectedOptionId('');
      return;
    }
    setSelectedOptionId(recordedOptionId || '');
  }, [currentPoll?.id, recordedOptionId]);

  const voteStats = useMemo(() => {
    if (!currentPoll) {
      return { totalVotes: 0, counts: {} as Record<string, number> };
    }
    const counts: Record<string, number> = {};
    for (const opt of currentPoll.options) {
      counts[opt.id] = 0;
    }
    let totalVotes = 0;
    for (const choice of Object.values(currentPoll.votesByUser)) {
      if (choice in counts) {
        counts[choice] += 1;
        totalVotes += 1;
      }
    }
    return { totalVotes, counts };
  }, [currentPoll]);

  const isSameAsRecorded = hasVoted && selectedOptionId === recordedOptionId;
  const canSubmit = Boolean(
    currentPoll &&
      selectedOptionId &&
      !isSubmitting &&
      !isSameAsRecorded,
  );

  const handleVoteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentPoll || !selectedOptionId || isSubmitting || isSameAsRecorded) return;
    setIsSubmitting(true);
    try {
      await onSubmitVote(currentPoll.id, selectedOptionId);
      setJustSubmittedPollId(currentPoll.id);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreatePollSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!onCreatePoll) return;
    const cleanQuestion = draftQuestion.trim();
    const cleanOptions = draftOptions.map((o) => o.trim()).filter(Boolean);
    if (!cleanQuestion) {
      setDraftError('Please enter a poll question.');
      return;
    }
    if (cleanOptions.length < 2) {
      setDraftError('Please provide at least two poll options.');
      return;
    }
    setDraftError(null);
    onCreatePoll({
      question: cleanQuestion,
      subtitle: draftSubtitle.trim() || undefined,
      options: cleanOptions,
    });
    setDraftQuestion('');
    setDraftSubtitle('Voice your opinion on current initiatives');
    setDraftOptions(['', '', '']);
    setCreateModalOpen(false);
    setExpanded(true);
  };

  return (
    <section
      aria-label="Team Feedback & Polls"
      className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5 ${
          expanded ? 'border-b border-slate-100 dark:border-slate-800' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white dark:bg-indigo-600">
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
              Team Feedback &amp; Polls
            </h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {currentPoll?.subtitle || 'Voice your opinion on current initiatives'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {canManagePolls && onCreatePoll && (
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Poll</span>
            </button>
          )}
          <button
            type="button"
            id="team-polls-toggle"
            aria-expanded={expanded}
            aria-controls="team-feedback-polls-body"
            aria-label={expanded ? 'Collapse Team Feedback & Polls' : 'Expand Team Feedback & Polls'}
            title={expanded ? 'Collapse' : 'Expand'}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Body */}
      {expanded && (
        <div id="team-feedback-polls-body" aria-labelledby="team-polls-toggle" className="p-4 sm:p-5">
          {!currentPoll ? (
            <div className="py-6 text-center">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                No active team polls right now.
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Check back later for upcoming initiative feedback polls.
              </p>
            </div>
          ) : (
            <form onSubmit={handleVoteSubmit} className="space-y-4">
              {activePolls.length > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Active polls">
                    {activePolls.map((poll, idx) => {
                      const active = poll.id === currentPoll.id;
                      return (
                        <button
                          key={poll.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            setActivePollId(poll.id);
                            setJustSubmittedPollId(null);
                          }}
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#0F172A] text-white dark:bg-indigo-600'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                          }`}
                        >
                          Poll {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                  {canManagePolls && onDeletePoll && activePolls.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeletePoll(currentPoll.id)}
                      title="Archive this poll"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              )}

              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {currentPoll.question}
                </h3>
                <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {voteStats.totalVotes} {voteStats.totalVotes === 1 ? 'vote' : 'votes'} recorded
                  <span aria-hidden="true"> · </span>
                  <span>
                    {hasVoted ? 'You have voted on this initiative' : 'Select one option to submit'}
                  </span>
                </p>
              </div>

              <fieldset className="space-y-2">
                <legend className="sr-only">{currentPoll.question}</legend>
                {currentPoll.options.map((opt) => {
                  const isChecked = selectedOptionId === opt.id;
                  const isRecordedChoice = recordedOptionId === opt.id;
                  const optVotes = voteStats.counts[opt.id] ?? 0;
                  const optPct =
                    voteStats.totalVotes > 0
                      ? Math.round((optVotes / voteStats.totalVotes) * 100)
                      : 0;

                  return (
                    <label
                      key={opt.id}
                      className={`block cursor-pointer rounded-lg border px-3.5 py-2.5 transition-colors ${
                        isChecked
                          ? 'border-[#0F172A] bg-slate-50 dark:border-indigo-500 dark:bg-indigo-950/30'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <input
                            type="radio"
                            name={`poll-${currentPoll.id}`}
                            value={opt.id}
                            checked={isChecked}
                            disabled={isSubmitting}
                            onChange={() => setSelectedOptionId(opt.id)}
                            className="h-4 w-4 shrink-0 border-slate-300 text-[#0F172A] accent-[#0F172A] focus:ring-[#0F172A] dark:border-slate-600 dark:accent-indigo-500 dark:focus:ring-indigo-500"
                          />
                          <span className="text-xs font-semibold text-slate-800 sm:text-[13px] dark:text-slate-100">
                            {opt.label}
                          </span>
                        </div>

                        {hasVoted && (
                          <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                            {isRecordedChoice && (
                              <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                                Your vote
                              </span>
                            )}
                            <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">
                              {optPct}% ({optVotes})
                            </span>
                          </div>
                        )}
                      </div>

                      {hasVoted && (
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isRecordedChoice
                                ? 'bg-[#0F172A] dark:bg-indigo-500'
                                : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                            style={{ width: `${optPct}%` }}
                          />
                        </div>
                      )}
                    </label>
                  );
                })}
              </fieldset>

              {(justSubmittedPollId === currentPoll.id || hasVoted) && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {selectedOptionId !== recordedOptionId && selectedOptionId
                      ? 'New selection ready — click Update Vote to save your updated response.'
                      : 'Vote recorded — Thank you for sharing your feedback.'}
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 text-xs font-bold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
              >
                {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>
                  {isSubmitting
                    ? 'Submitting Vote...'
                    : isSameAsRecorded
                      ? 'Vote Recorded'
                      : hasVoted
                        ? 'Update Vote'
                        : 'Submit Vote'}
                </span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* Super Admin New Poll Modal */}
      {createModalOpen && canManagePolls && onCreatePoll && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 backdrop-blur-xs dark:bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-poll-modal-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#0F172A] dark:text-indigo-400" />
                <h3
                  id="create-poll-modal-title"
                  className="font-display text-sm font-bold text-slate-900 dark:text-slate-100"
                >
                  Create Initiative Poll
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePollSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
              {draftError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  {draftError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Poll Question <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={draftQuestion}
                  onChange={(e) => setDraftQuestion(e.target.value)}
                  placeholder="e.g., Which Q3 workspace upgrade should take priority?"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Subtitle
                </label>
                <input
                  type="text"
                  value={draftSubtitle}
                  onChange={(e) => setDraftSubtitle(e.target.value)}
                  className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Answer Choices (2–5)
                  </label>
                  {draftOptions.length < 5 && (
                    <button
                      type="button"
                      onClick={() => setDraftOptions((prev) => [...prev, ''])}
                      className="text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      + Add Option
                    </button>
                  )}
                </div>
                {draftOptions.map((optVal, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={optVal}
                      onChange={(e) =>
                        setDraftOptions((prev) =>
                          prev.map((item, i) => (i === index ? e.target.value : item)),
                        )
                      }
                      placeholder={`Option ${index + 1}`}
                      className="h-9 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    {draftOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftOptions((prev) => prev.filter((_, i) => i !== index))
                        }
                        aria-label={`Remove option ${index + 1}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  Publish Poll
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
