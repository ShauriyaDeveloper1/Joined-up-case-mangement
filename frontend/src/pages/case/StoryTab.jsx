import { useEffect, useRef, useState } from "react";
import { story as storyApi } from "../../api/endpoints";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../context/ToastContext";
import {
  Badge,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  InfoBanner,
  Loading,
  Modal,
  SectionTitle,
  Spinner,
  StatusBadge,
} from "../../components/ui";
import { formatDate, titleCase, truncateMiddle } from "../../lib/format";

function Recorder({ onRecorded, busy }) {
  const [mode, setMode] = useState("audio");
  const [starting, setStarting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const mountedRef = useRef(false);

  const supported =
    typeof window !== "undefined" &&
    "MediaRecorder" in window &&
    !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (recorderRef.current) recorderRef.current.onstop = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  async function start() {
    setError(null);
    setStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === "video",
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      chunksRef.current = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const mime = (rec.mimeType || (mode === "video" ? "video/webm" : "audio/webm")).split(";")[0];
        const ext = mime.includes("mp4")
          ? mime.startsWith("audio")
            ? "m4a"
            : "mp4"
          : mime.includes("ogg")
            ? "ogg"
            : "webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        onRecorded(
          new File([blob], `${mode === "video" ? "recorded-video" : "recorded-voice"}.${ext}`, {
            type: mime,
          }),
        );
      };
      recorderRef.current = rec;
      rec.start();
      setElapsed(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    } catch {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (!mountedRef.current) return;
      setError(
        "Could not access your camera or microphone. Check browser permissions, or upload a file instead.",
      );
    } finally {
      if (mountedRef.current) setStarting(false);
    }
  }

  function stop() {
    recorderRef.current?.stop();
    if (timerRef.current) window.clearInterval(timerRef.current);
    setRecording(false);
  }

  if (!supported) return null;

  return (
    <div className="rounded-xl border border-line bg-surface p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">Record in your browser</p>
        <div className="flex gap-1.5">
          {[
            ["audio", "Voice"],
            ["video", "Video"],
          ].map(([m, label]) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              disabled={starting || recording}
              onClick={() => setMode(m)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                mode === m
                  ? "bg-brand-50 text-brand-700 ring-1 ring-brand-200"
                  : "text-slate-500 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-3">
        {recording ? (
          <>
            <span className="flex items-center gap-1.5 text-sm font-medium text-danger-600">
              <span className="h-2 w-2 animate-pulse rounded-full bg-danger-500" />
              {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
            </span>
            <button type="button" className="btn-danger ml-auto py-1.5 text-xs" onClick={stop}>
              Stop and upload
            </button>
          </>
        ) : (
          <button type="button" className="btn-secondary py-1.5 text-xs" onClick={start} disabled={busy || starting}>
            {starting ? "Waiting for permission…" : "Start recording"}
          </button>
        )}
      </div>

      <p className="mt-1.5 text-xs text-slate-400">
        {mode === "video" ? "Uses your camera and microphone." : "Uses your microphone."} Select Stop and upload to save the recording.
      </p>
      {error ? <p className="mt-1.5 text-xs font-medium text-danger-600">{error}</p> : null}
    </div>
  );
}

export default function StoryTab({ caseData, isStudent, role }) {
  const { push } = useToast();
  const fileRef = useRef(null);

  const storiesQ = useAsync(() => storyApi.list(caseData.id), [caseData.id]);
  const transcriptQ = useAsync(() => storyApi.transcript(caseData.id), [caseData.id]);
  const summaryQ = useAsync(() => storyApi.summary(caseData.id), [caseData.id]);

  const [textForm, setTextForm] = useState({ content: "", language: "en" });
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [approving, setApproving] = useState(false);
  const [approval, setApproval] = useState({
    approved: true,
    feedback: "",
    what_happened: "",
    what_student_needs: "",
    what_student_struggles_with: "",
  });

  const videos = storiesQ.data || [];
  const transcript = transcriptQ.notFound ? null : transcriptQ.data;
  const summary = summaryQ.notFound ? null : summaryQ.data;

  async function run(key, fn, successMsg) {
    setBusy(key);
    setError(null);
    try {
      await fn();
      if (successMsg) push(successMsg, "success");
      return true;
    } catch (err) {
      setError(err.message);
      push(err.message, "error");
      return false;
    } finally {
      setBusy(null);
    }
  }

  const reloadAll = () => {
    storiesQ.reload();
    transcriptQ.reload();
    summaryQ.reload();
  };

  async function uploadFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await run("upload", () => storyApi.upload(caseData.id, file), "Story uploaded.");
    if (ok) reloadAll();
    e.target.value = "";
  }

  async function uploadRecorded(file) {
    const ok = await run("upload", () => storyApi.upload(caseData.id, file), "Recorded story uploaded.");
    if (ok) reloadAll();
  }

  async function submitText(e) {
    e.preventDefault();
    const ok = await run(
      "text",
      () => storyApi.submitText(caseData.id, textForm),
      "Your story was saved.",
    );
    if (ok) {
      setTextForm({ content: "", language: "en" });
      reloadAll();
    }
  }

  async function transcribe() {
    const ok = await run(
      "transcribe",
      () => storyApi.transcribe(caseData.id, {}),
      "Transcription complete.",
    );
    if (ok) transcriptQ.reload();
  }

  async function generateSummary() {
    const ok = await run("generate", () => storyApi.generateSummary(caseData.id, {}), "Summary generated.");
    if (ok) summaryQ.reload();
  }

  async function submitApproval(e) {
    e.preventDefault();
    const payload = { approved: approval.approved };
    if (approval.feedback.trim()) payload.feedback = approval.feedback.trim();
    if (approval.approved) {
      if (approval.what_happened.trim()) payload.what_happened = approval.what_happened.trim();
      if (approval.what_student_needs.trim())
        payload.what_student_needs = approval.what_student_needs.trim();
      if (approval.what_student_struggles_with.trim())
        payload.what_student_struggles_with = approval.what_student_struggles_with.trim();
    }
    const ok = await run(
      "approve",
      () => storyApi.approveSummary(caseData.id, payload),
      approval.approved ? "Summary approved." : "Change request sent.",
    );
    if (ok) {
      setApproving(false);
      summaryQ.reload();
    }
  }

  function openApproval() {
    setApproval({
      approved: true,
      feedback: "",
      what_happened: summary?.what_happened || "",
      what_student_needs: summary?.what_student_needs || "",
      what_student_struggles_with: summary?.what_student_struggles_with || "",
    });
    setApproving(true);
  }

  const pendingApproval = summary?.status === "pending_review";
  const canManage = isStudent || role === "case_owner";
  const hasMedia = videos.length > 0;

  return (
    <div className="space-y-5">
      {error && <ErrorBanner error={{ message: error }} />}

      <div className={isStudent ? "grid items-start gap-5 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" : undefined}>
        {isStudent && (
          <Card className="min-w-0 p-5 sm:p-6">
            <SectionTitle title="Share your story" subtitle="Describe what happened and what support you’re looking for." />

            <form onSubmit={submitText} className="space-y-4">
              <label className="block">
                <span className="label">Write your story</span>
                <textarea
                  required
                  minLength={10}
                  rows={7}
                  className="input resize-y"
                  placeholder="Start with what you’d like your support team to understand…"
                  value={textForm.content}
                  onChange={(e) => setTextForm((f) => ({ ...f, content: e.target.value }))}
                />
              </label>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <label className="w-40">
                  <span className="label">Story language</span>
                  <select
                    className="input"
                    value={textForm.language}
                    onChange={(e) => setTextForm((f) => ({ ...f, language: e.target.value }))}
                  >
                    <option value="en">English</option>
                    <option value="es">Español</option>
                    <option value="fr">Français</option>
                    <option value="hi">हिन्दी</option>
                    <option value="ar">العربية</option>
                  </select>
                </label>
                <button type="submit" disabled={busy !== null} className="btn-primary">
                  {busy === "text" && <Spinner className="h-4 w-4" />}
                  Save story
                </button>
              </div>
            </form>

            <details className="group mt-5 rounded-xl border border-line bg-paper">
              <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
                Record or upload instead
                <span className="text-lg leading-none text-muted group-open:rotate-45" aria-hidden="true">+</span>
              </summary>
              <div className="space-y-4 border-t border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted">Audio or video, up to 100 MB.</p>
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={busy !== null} className="btn-secondary">
                    {busy === "upload" ? "Uploading…" : "Choose file"}
                  </button>
                  <input ref={fileRef} type="file" className="hidden" accept="video/*,audio/*" onChange={uploadFile} />
                </div>
                <Recorder onRecorded={uploadRecorded} busy={busy !== null} />
              </div>
            </details>

            {hasMedia && (
              <div className="mt-5 border-t border-line pt-4">
                <h3 className="mb-2 font-sans text-sm font-semibold text-ink">Uploaded recordings</h3>
                <ul className="divide-y divide-line">
                  {videos.map((v) => (
                    <li key={v.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink" title={v.original_filename}>
                          {truncateMiddle(v.original_filename)}
                        </p>
                        <p className="text-xs text-muted">{(v.file_size_bytes / 1024 / 1024).toFixed(1)} MB · {formatDate(v.created_at)}</p>
                      </div>
                      <Badge tone="slate">{v.status}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        )}

        <div className="min-w-0 space-y-4">
          {isStudent && (
            <Card className="p-5">
              <SectionTitle title="Transcript" subtitle="Review the text that will be used to draft your summary." />
              {transcriptQ.loading ? (
                <Loading label="Loading transcript…" />
              ) : transcriptQ.error && !transcriptQ.notFound ? (
                <ErrorBanner error={transcriptQ.error} onRetry={transcriptQ.reload} />
              ) : !transcript ? (
                <EmptyState
                  title="No transcript yet"
                  description={hasMedia
                    ? "Create a transcript from your latest recording."
                    : "Save a written story or upload a recording to get started."}
                  action={hasMedia && (
                    <button type="button" onClick={transcribe} disabled={busy !== null} className="btn-secondary">
                      {busy === "transcribe" && <Spinner className="h-4 w-4" />}
                      Transcribe recording
                    </button>
                  )}
                />
              ) : (
                <>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <Badge tone={transcript.source_type === "text" ? "brand" : "slate"}>
                      {transcript.source_type === "text" ? "Written story" : titleCase(transcript.source_type)}
                    </Badge>
                    <span className="text-xs text-muted">{formatDate(transcript.created_at)}</span>
                  </div>
                  <div className="max-h-[340px] overflow-y-auto rounded-xl border border-line bg-paper p-4">
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{transcript.content}</p>
                  </div>
                </>
              )}
            </Card>
          )}

          <Card className="p-5">
            <SectionTitle
              title="Story summary"
              subtitle={isStudent
                ? "Review a draft of the key details before approving it for sharing."
                : "Review the summary and its approval status."}
              action={summary && !pendingApproval && canManage && (
                <button type="button" onClick={generateSummary} disabled={busy !== null} className="btn-secondary">
                  {busy === "generate" && <Spinner className="h-4 w-4" />}
                  Regenerate
                </button>
              )}
            />

            {summaryQ.loading ? (
              <Loading label="Loading summary…" />
            ) : summaryQ.error && !summaryQ.notFound ? (
              <ErrorBanner error={summaryQ.error} onRetry={summaryQ.reload} />
            ) : !summary ? (
              <EmptyState
                icon=""
                title="No summary yet"
                description={transcript && canManage
                  ? "Use the transcript to create a draft for review."
                  : "A transcript is needed before a summary can be drafted."}
                action={
                  transcript && canManage ? (
                    <button type="button" onClick={generateSummary} disabled={busy !== null} className="btn-primary">
                      {busy === "generate" ? <Spinner className="h-4 w-4" /> : null}
                      Draft summary
                    </button>
                  ) : null
                }
              />
            ) : (
              <>
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <StatusBadge value={summary.status} />
                  {!isStudent && <Badge tone="slate">{summary.provider}</Badge>}
                  <span className="text-xs text-slate-400">
                    Updated {formatDate(summary.updated_at)}
                  </span>
                  {summary.approved_at ? (
                    <span className="text-xs font-medium text-success-600">
                      Approved {formatDate(summary.approved_at)}
                    </span>
                  ) : null}
                </div>

                {pendingApproval && isStudent ? (
                  <InfoBanner tone="amber">
                    <strong>Ready for your review.</strong> Check the details and make any edits before approving.
                  </InfoBanner>
                ) : null}

                <div className={`mt-4 grid gap-2.5 ${isStudent ? "" : "lg:grid-cols-3"}`}>
                  {[
                    ["What happened", summary.what_happened],
                    ["Support needed", summary.what_student_needs],
                    ["Current challenges", summary.what_student_struggles_with],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl border border-line bg-paper p-3.5">
                      <h3 className="font-sans text-sm font-semibold text-ink">{label}</h3>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted">
                        {value}
                      </p>
                    </div>
                  ))}
                </div>

                {summary.student_feedback ? (
                  <div className="mt-4 rounded-xl border border-slate-200 p-4">
                    <p className="text-sm font-semibold text-ink">
                      {isStudent ? "Your previous feedback" : "Student feedback"}
                    </p>
                    <p className="mt-1.5 text-sm text-slate-600">{summary.student_feedback}</p>
                  </div>
                ) : null}

                {isStudent && pendingApproval ? (
                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <button onClick={openApproval} className="btn-primary">
                      Review and approve
                    </button>
                    <button
                      onClick={() => {
                        setApproval((a) => ({ ...a, approved: false }));
                        setApproving(true);
                      }}
                      className="btn-secondary"
                    >
                      Request changes
                    </button>
                  </div>
                ) : null}

                {!isStudent && summary.status === "pending_review" ? (
                  <div className="mt-4"><InfoBanner tone="slate">Awaiting student approval.</InfoBanner></div>
                ) : null}
              </>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={approving}
        onClose={() => setApproving(false)}
        title={approval.approved ? "Approve this summary" : "Request changes"}
        subtitle={approval.approved ? "Review or edit the draft before approving it for sharing." : "Describe what you’d like changed in the draft."}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setApproving(false)}>
              Cancel
            </button>
            <button
              type="submit"
              form="approve-summary"
              disabled={busy === "approve"}
              className={approval.approved ? "btn-primary" : "btn-danger"}
            >
              {busy === "approve" ? <Spinner className="h-4 w-4" /> : null}
              {approval.approved ? "Approve summary" : "Send feedback"}
            </button>
          </>
        }
      >
        <form id="approve-summary" onSubmit={submitApproval} className="space-y-4">
          <Field label="What happened">
            <textarea
              rows={3}
              className="input resize-y"
              value={approval.what_happened}
              onChange={(e) => setApproval((a) => ({ ...a, what_happened: e.target.value }))}
            />
          </Field>
          <Field label="What you need">
            <textarea
              rows={3}
              className="input resize-y"
              value={approval.what_student_needs}
              onChange={(e) => setApproval((a) => ({ ...a, what_student_needs: e.target.value }))}
            />
          </Field>
          <Field label="Current challenges">
            <textarea
              rows={3}
              className="input resize-y"
              value={approval.what_student_struggles_with}
              onChange={(e) =>
                setApproval((a) => ({ ...a, what_student_struggles_with: e.target.value }))
              }
            />
          </Field>
          <Field
            label={approval.approved ? "Anything to add (optional)" : "What should change?"}
            hint={approval.approved ? "Optional." : "Required when requesting changes."}
          >
            <textarea
              rows={3}
              required={!approval.approved}
              className="input resize-y"
              placeholder={approval.approved ? "Optional note…" : "e.g. Please remove the part about my job."}
              value={approval.feedback}
              onChange={(e) => setApproval((a) => ({ ...a, feedback: e.target.value }))}
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
