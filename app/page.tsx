"use client";

import { useCallback, useMemo, useState } from "react";
import { clsx } from "clsx";

type Draft = {
  subject: string;
  body: string;
};

type GenerateRequest = {
  audience: string;
  objective: string;
  bullets: string;
  tone: string;
  length: "short" | "medium" | "long";
  language: string;
  subjectHint?: string;
  replyMode: "new" | "reply";
  senderName?: string;
  customInstructions?: string;
  draft?: Draft;
  revisionInstruction?: string;
};

export default function Page() {
  const [audience, setAudience] = useState("");
  const [objective, setObjective] = useState("");
  const [bullets, setBullets] = useState("");
  const [tone, setTone] = useState("Professional");
  const [length, setLength] = useState<"short" | "medium" | "long">("medium");
  const [language, setLanguage] = useState("English");
  const [subjectHint, setSubjectHint] = useState("");
  const [replyMode, setReplyMode] = useState<"new" | "reply">("new");
  const [senderName, setSenderName] = useState("");
  const [customInstructions, setCustomInstructions] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const disabled = useMemo(() => loading || (!objective && bullets.trim().length === 0), [loading, objective, bullets]);

  const doGenerate = useCallback(async (payload: Partial<GenerateRequest> = {}) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audience,
          objective,
          bullets,
          tone,
          length,
          language,
          subjectHint,
          replyMode,
          senderName,
          customInstructions,
          draft,
          ...payload,
        } satisfies GenerateRequest),
      });
      if (!res.ok) throw new Error(`Request failed: ${res.status}`);
      const data = (await res.json()) as Draft;
      setDraft(data);
    } catch (e: any) {
      setError(e?.message ?? "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, [audience, objective, bullets, tone, length, language, subjectHint, replyMode, senderName, customInstructions, draft]);

  const onShorter = () => draft && doGenerate({ draft, revisionInstruction: "Make it shorter while preserving key points." });
  const onLonger = () => draft && doGenerate({ draft, revisionInstruction: "Make it more detailed with concrete specifics." });
  const onMoreFormal = () => draft && doGenerate({ draft, revisionInstruction: "Make the tone more formal and polished." });
  const onMoreCasual = () => draft && doGenerate({ draft, revisionInstruction: "Make the tone more friendly and casual." });
  const onFixGrammar = () => draft && doGenerate({ draft, revisionInstruction: "Fix grammar, clarity, and flow without changing meaning." });

  const mailtoHref = useMemo(() => {
    if (!draft) return "#";
    const subject = encodeURIComponent(draft.subject || "");
    const body = encodeURIComponent(draft.body || "");
    return `mailto:?subject=${subject}&body=${body}`;
  }, [draft]);

  return (
    <main>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="card p-6">
          <h2 className="text-lg font-semibold mb-4">Inputs</h2>
          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Audience</label>
              <input type="text" placeholder="e.g., Hiring Manager at Acme"
                     value={audience} onChange={e => setAudience(e.target.value)} />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Objective</label>
              <input type="text" placeholder="e.g., Request a meeting about proposal"
                     value={objective} onChange={e => setObjective(e.target.value)} />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Key points / bullets</label>
              <textarea rows={5} placeholder={"- Introduce yourself\n- Context about the project\n- Ask for 30-min meeting"}
                        value={bullets} onChange={e => setBullets(e.target.value)} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Tone</label>
                <select value={tone} onChange={e => setTone(e.target.value)}>
                  {[
                    "Professional",
                    "Friendly",
                    "Concise",
                    "Persuasive",
                    "Apologetic",
                    "Warm",
                    "Direct",
                  ].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Length</label>
                <select value={length} onChange={e => setLength(e.target.value as any)}>
                  <option value="short">Short</option>
                  <option value="medium">Medium</option>
                  <option value="long">Long</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Language</label>
                <input type="text" value={language} onChange={e => setLanguage(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Subject hint (optional)</label>
                <input type="text" value={subjectHint} onChange={e => setSubjectHint(e.target.value)} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Mode</label>
                <select value={replyMode} onChange={e => setReplyMode(e.target.value as any)}>
                  <option value="new">New email</option>
                  <option value="reply">Reply</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Sender name (optional)</label>
                <input type="text" value={senderName} onChange={e => setSenderName(e.target.value)} />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Custom instructions (optional)</label>
              <input type="text" placeholder="e.g., include strong CTA and deadline"
                     value={customInstructions} onChange={e => setCustomInstructions(e.target.value)} />
            </div>

            <div className="flex gap-3 pt-2">
              <button className="btn" disabled={disabled} onClick={() => doGenerate()}>Generate</button>
              <button className="secondary" disabled={loading} onClick={() => { setDraft(null); setError(null); }}>Reset</button>
            </div>
            {error && <div className="text-red-600 text-sm">{error}</div>}
          </div>
        </section>

        <section className="card p-6">
          <h2 className="text-lg font-semibold mb-4">Output</h2>
          {draft ? (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Subject</label>
                <input value={draft.subject} onChange={e => setDraft({ ...draft, subject: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Body</label>
                <textarea rows={14} value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} />
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="secondary" onClick={() => navigator.clipboard.writeText(draft.subject)}>Copy subject</button>
                <button className="secondary" onClick={() => navigator.clipboard.writeText(draft.body)}>Copy body</button>
                <a className={clsx("btn inline-flex items-center", loading && "pointer-events-none opacity-60")}
                   href={mailtoHref} onClick={e => loading && e.preventDefault()}>Open in mail</a>
              </div>
              <div className="pt-2 flex flex-wrap gap-2">
                <button className="secondary" disabled={!draft || loading} onClick={onShorter}>Shorter</button>
                <button className="secondary" disabled={!draft || loading} onClick={onLonger}>Longer</button>
                <button className="secondary" disabled={!draft || loading} onClick={onMoreFormal}>More formal</button>
                <button className="secondary" disabled={!draft || loading} onClick={onMoreCasual}>More casual</button>
                <button className="secondary" disabled={!draft || loading} onClick={onFixGrammar}>Fix grammar</button>
                <button className="btn" disabled={loading} onClick={() => doGenerate({ draft, revisionInstruction: "Regenerate with the same intent, fresh wording." })}>Regenerate</button>
              </div>
            </div>
          ) : (
            <div className="text-gray-600 text-sm">
              Your email draft will appear here after generation.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
