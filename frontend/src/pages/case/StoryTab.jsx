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
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const supported =
    typeof window !== "undefined" &&
    "MediaRecorder" in window &&
    !!navigator.mediaDevices?.getUserMedia;

  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (timerRef.current) window.clearInterval(timerRef.current);
    },
    [],
  );

  async function start() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === "video",
      });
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
      setError(
        "Could not access your camera or microphone. Check browser permissions, or upload a file instead.",
      );
    }
  }

  function stop() {
    recorderRef.current?.stop();
    if (timerRef.current) window.clearInterval(timerRef.current);
    setRecording(false);
  }

  if (!supported) return null;

  return (
    <div className="rounded-xl border border-slate-200 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700">Or record it</p>
        <div className="flex gap-1.5">
          {[
            ["audio", " Voice"],
            ["video", "Video"],
          ].map(([m, label]) => (
            <button
              key={m}
              type="button"
              disabled={recording}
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
              Stop &amp; upload
            </button>
          </>
        ) : (
          <button type="button" className="btn-secondary py-1.5 text-xs" onClick={start} disabled={busy}>
            Start recording
          </button>
        )}
      </div>

      <p className="mt-1.5 text-xs text-slate-400">
        {mode === "video" ? "Camera + microphone" : "Microphone only"} · nothing leaves your
        browser until you stop.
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
      "Your story has been saved as a transcript.",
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
      approval.approved ? "Summary approved and shared." : "Feedback sent — summary rejected.",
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

  const pendingApproval = summary && summary.status === "pending_review";
  // Only the student records or edits their story; everyone else is read-only.
  const canUpload = isStudent;
  const canText = isStudent;
  const canWrite = isStudent;
  // Story tooling (transcribing, drafting the summary) is for the student and
  // the case owner who prepares it for the student's approval.
  const canManage = isStudent || role === "case_owner";

  return (
    <div className="space-y-5">
      {error ? <ErrorBanner error={{ message: error }} /> : null}

      <div className={`grid gap-5 ${canWrite ? "xl:grid-cols-2" : ""}`}>
        {/* --- Story input: only for people who can actually add one --- */}
        {canWrite ? (
        <Card className="p-5">
          <SectionTitle
            title="1 · Tell your story"
            subtitle="Upload a video or write it in your own words. Either way, it becomes one transcript."
          />

          <div className="space-y-3">
            {canUpload ? (
              <>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy === "upload"}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 px-6 py-8 text-center transition hover:border-brand-400 hover:bg-brand-50/40 disabled:opacity-60"
                >
                  <span className="text-sm font-semibold text-slate-700">
                    {busy === "upload" ? "Uploading…" : "Upload a video or audio file"}
                  </span>
                  <span className="text-xs text-slate-400">
                    mp4, mov, webm, mp3, wav… up to 100 MB
                  </span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  accept="video/*,audio/*"
                  onChange={uploadFile}
                />

                <Recorder onRecorded={uploadRecorded} busy={busy === "upload"} />
              </>
            ) : null}

            {canText ? (
              <>
                {canUpload ? (
                  <div className="flex items-center gap-3">
                    <span className="h-px flex-1 bg-slate-100" />
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      or write it
                    </span>
                    <span className="h-px flex-1 bg-slate-100" />
                  </div>
                ) : null}

                <form onSubmit={submitText} className="space-y-3">
                  <textarea
                    required
                    minLength={10}
                    rows={6}
                    className="input resize-y"
                    placeholder="Tell us what's been happening, in as much or as little detail as you like…"
                    value={textForm.content}
                    onChange={(e) => setTextForm((f) => ({ ...f, content: e.target.value }))}
                  />
                  <div className="flex items-center justify-between gap-3">
                    <select
                      className="input w-36"
                      value={textForm.language}
                      onChange={(e) => setTextForm((f) => ({ ...f, language: e.target.value }))}
                    >
                      <option value="en">English</option>
                      <option value="es">Español</option>
                      <option value="fr">Français</option>
                      <option value="hi">हिन्दी</option>
                      <option value="ar">العربية</option>
                    </select>
                    <button disabled={busy === "text"} className="btn-primary">
                      {busy === "text" ? <Spinner className="h-4 w-4" /> : null}
                      Submit story
                    </button>
                  </div>
                </form>
              </>
            ) : null}
          </div>

          {videos.length > 0 ? (
            <div className="mt-5 pt-4">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Uploaded media ({videos.length})
              </p>
              <ul className="space-y-2">
                {videos.map((v) => (
                  <li
                    key={v.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-700" title={v.original_filename}>
                        {truncateMiddle(v.original_filename)}
                      </p>
                      <p className="text-xs text-slate-400">
                        {(v.file_size_bytes / 1024 / 1024).toFixed(1)} MB ·{" "}
                        {formatDate(v.created_at)}
                      </p>
                    </div>
                    <Badge tone="slate">{v.status}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
        ) : null}

        {/* --- Transcript: raw story content is student-only --- */}
        {isStudent ? (
        <Card className="p-5">
          <SectionTitle
            title="2 · Transcript"
            subtitle="Machine-generated from your video, or straight from your written story."
            action={
              !transcript && canManage ? (
                <button
                  onClick={transcribe}
                  disabled={busy === "transcribe"}
                  className="btn-secondary py-2 text-xs"
                >
                  {busy === "transcribe" ? <Spinner className="h-4 w-4" /> : null}
                  {videos.length > 0 ? "Transcribe latest video" : "Create transcript"}
                </button>
              ) : null
            }
          />

          {transcriptQ.loading ? (
            <Loading label="Loading transcript…" />
          ) : transcriptQ.error && !transcriptQ.notFound ? (
            <ErrorBanner error={transcriptQ.error} onRetry={transcriptQ.reload} />
          ) : !transcript ? (
            <EmptyState
              icon=""
              title="No transcript yet"
              description={
                videos.length > 0
                  ? "Transcribe your uploaded video to produce a transcript the summary can use."
                  : "Submit a written story above, or upload a video to transcribe."
              }
              action={
                videos.length > 0 && canManage ? (
                  <button onClick={transcribe} disabled={busy === "transcribe"} className="btn-primary">
                    {busy === "transcribe" ? <Spinner className="h-4 w-4" /> : null}
                    Transcribe now
                  </button>
                ) : null
              }
            />
          ) : (
            <>
              <div className="mb-3 flex flex-wrap gap-2">
                <Badge tone={transcript.source_type === "video" ? "violet" : "brand"}>
                  {titleCase(transcript.source_type)}
                </Badge>
                {!isStudent ? (
                  <>
                    <Badge tone="slate">Provider: {transcript.provider}</Badge>
                    <Badge tone="slate">{transcript.language}</Badge>
                  </>
                ) : null}
                <span className="text-xs text-slate-400">
                  {formatDate(transcript.created_at)}
                </span>
              </div>
              <div className="max-h-[420px] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {transcript.content}
                </p>
              </div>
            </>
          )}
        </Card>
        ) : null}
      </div>

      {/* --- Summary --- */}
      <Card className="p-5">
        <SectionTitle
          title="3 · Shared summary"
          subtitle="An AI-drafted summary of what happened, what you need, and what you struggle with. Nothing is shared until you approve it."
          action={
            summary && !pendingApproval && canManage ? (
              <button onClick={generateSummary} disabled={busy === "generate"} className="btn-secondary py-2 text-xs">
                {busy === "generate" ? <Spinner className="h-4 w-4" /> : null}
                Regenerate
              </button>
            ) : null
          }
        />

        {summaryQ.loading ? (
          <Loading label="Loading summary…" />
        ) : summaryQ.error && !summaryQ.notFound ? (
          <ErrorBanner error={summaryQ.error} onRetry={summaryQ.reload} />
        ) : !summary ? (
          <EmptyState
            icon=""
            title="No summary yet"
            description="Generate one from your transcript. You'll be able to edit and approve it before anyone else sees it."
            action={
              transcript && canManage ? (
                <button onClick={generateSummary} disabled={busy === "generate"} className="btn-primary">
                  {busy === "generate" ? <Spinner className="h-4 w-4" /> : null}
                  Generate summary
                </button>
              ) : canManage ? (
                <span className="text-xs text-slate-400">Submit a transcript first.</span>
              ) : null
            }
          />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <StatusBadge value={summary.status} />
              <Badge tone="slate">{summary.provider}</Badge>
              <span className="text-xs text-slate-400">
                Updated {formatDate(summary.updated_at)}
              </span>
              {summary.approved_at ? (
                <span className="text-xs font-medium text-success-600">
                  Approved {formatDate(summary.approved_at)}
                </span>
              ) : null}
            </div>

            {pendingApproval ? (
              <InfoBanner tone="amber">
                 <strong>Awaiting your approval.</strong> This summary has not been shared with
                any department yet.
              </InfoBanner>
            ) : null}

            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {[
                ["What happened", summary.what_happened, ""],
                ["What you need", summary.what_student_needs, ""],
                ["What you struggle with", summary.what_student_struggles_with, ""],
              ].map(([label, value, icon]) => (
                <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {icon} {label}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {value}
                  </p>
                </div>
              ))}
            </div>

            {summary.student_feedback ? (
              <div className="mt-4 rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Your previous feedback
                </p>
                <p className="mt-1.5 text-sm text-slate-600">{summary.student_feedback}</p>
              </div>
            ) : null}

            {isStudent && pendingApproval ? (
              <div className="mt-5 flex flex-wrap gap-2.5">
                <button onClick={openApproval} className="btn-primary">
                   Review & approve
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
              <InfoBanner tone="slate">
                Only the student can approve or reject this summary.
              </InfoBanner>
            ) : null}
          </>
        )}
      </Card>

      <Modal
        open={approving}
        onClose={() => setApproving(false)}
        title={approval.approved ? "Approve this summary" : "Request changes"}
        subtitle="Your edits become the version shared with support teams."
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
              {approval.approved ? "Approve & share" : "Send feedback"}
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
          <Field label="What you struggle with">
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
