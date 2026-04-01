"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { supabase, isConfigured } from "@/lib/supabase";
import { SAMPLE_TRANSCRIPTS } from "@/lib/prompts";
import type { MeetingSummary, StreamChunk } from "@/types";

type View = "dashboard" | "recordings" | "library" | "insights" | "settings";
type Tab = "recent" | "favorites" | "shared";

export default function Home() {
  // Core state
  const [transcript, setTranscript] = useState("");
  const [summary, setSummary] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [activeView, setActiveView] = useState<View>("dashboard");
  const [activeTab, setActiveTab] = useState<Tab>("recent");

  // History
  const [pastMeetings, setPastMeetings] = useState<MeetingSummary[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [selectedMeeting, setSelectedMeeting] = useState<MeetingSummary | null>(null);

  // UI state
  const [searchQuery, setSearchQuery] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [showNewMeeting, setShowNewMeeting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Settings state
  const [settingsModel, setSettingsModel] = useState("gemini-2.5-flash");
  const [settingsTheme, setSettingsTheme] = useState("dark");
  const [settingsAutoSave, setSettingsAutoSave] = useState(true);

  // Load past meetings
  useEffect(() => {
    if (isConfigured) fetchPastMeetings();
  }, []);

  // Load favorites from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("mm-favorites");
    if (saved) setFavorites(new Set(JSON.parse(saved)));
  }, []);

  const fetchPastMeetings = async () => {
    const { data } = await supabase
      .from("summaries")
      .select("id, title, transcript_preview, summary_markdown, action_items, created_at")
      .order("created_at", { ascending: false })
      .limit(50);
    if (data) setPastMeetings(data);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 3000);
  };

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      localStorage.setItem("mm-favorites", JSON.stringify([...next]));
      return next;
    });
  };

  // Summarize
  const handleSubmit = useCallback(async () => {
    if (!transcript.trim() || isLoading) return;
    setIsLoading(true);
    setSummary("");
    setSelectedMeeting(null);
    setActiveView("dashboard");

    try {
      const response = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript }),
      });

      if (!response.ok) {
        const err = await response.json();
        setSummary(`Error: ${err.error || "Failed to generate summary"}`);
        setIsLoading(false);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) { setSummary("Error: Unable to read stream"); setIsLoading(false); return; }

      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const chunk: StreamChunk = JSON.parse(line.slice(6));
            if (chunk.type === "chunk" && chunk.content) {
              setSummary((prev) => prev + chunk.content);
            } else if (chunk.type === "done") {
              fetchPastMeetings();
            } else if (chunk.type === "error") {
              setSummary((prev) => prev + `\n\nError: ${chunk.message}`);
            }
          } catch { /* skip malformed */ }
        }
      }
    } catch (err) {
      setSummary(`Error: ${err instanceof Error ? err.message : "Network error"}`);
    } finally {
      setIsLoading(false);
    }
  }, [transcript, isLoading]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(summary);
    setCopied(true);
    showToast("Copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([summary], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `meeting-summary-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Downloaded as Markdown");
  };

  const handleShare = () => {
    const text = `Meeting Summary\n\n${summary}`;
    if (navigator.share) {
      navigator.share({ title: "Meeting Summary", text });
    } else {
      navigator.clipboard.writeText(text);
      showToast("Summary copied for sharing");
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setTranscript(ev.target?.result as string);
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleNewMeeting = () => {
    setTranscript("");
    setSummary("");
    setSelectedMeeting(null);
    setActiveView("dashboard");
    setShowNewMeeting(false);
  };

  const handleSelectMeeting = (m: MeetingSummary) => {
    setSelectedMeeting(m);
    setSummary(m.summary_markdown);
    setTranscript(m.transcript_preview || "");
    setActiveView("dashboard");
  };

  const filteredMeetings = pastMeetings.filter((m) => {
    const matchesSearch = !searchQuery || m.title.toLowerCase().includes(searchQuery.toLowerCase()) || m.transcript_preview?.toLowerCase().includes(searchQuery.toLowerCase());
    if (activeTab === "favorites") return matchesSearch && favorites.has(m.id);
    return matchesSearch;
  });

  const totalActionItems = pastMeetings.reduce((sum, m) => sum + (m.action_items?.length || 0), 0);

  // Navigation items
  const navItems: { icon: string; label: string; view: View }[] = [
    { icon: "dashboard", label: "Dashboard", view: "dashboard" },
    { icon: "mic_none", label: "Recordings", view: "recordings" },
    { icon: "folder_open", label: "Team Library", view: "library" },
    { icon: "insights", label: "Insights", view: "insights" },
    { icon: "settings", label: "Settings", view: "settings" },
  ];

  return (
    <div className="flex h-screen w-full bg-mm-bg">
      {/* ── Sidebar ── */}
      <aside className="h-screen w-64 flex flex-col fixed left-0 top-0 z-40 bg-mm-bg border-r-0">
        {/* Brand */}
        <div className="px-6 pt-8 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg primary-gradient flex items-center justify-center">
              <span className="material-symbols-outlined text-mm-on-primary" style={{ fontVariationSettings: "'FILL' 1" }}>psychology</span>
            </div>
            <div className="flex flex-col">
              <h1 className="text-xl font-bold tracking-tighter text-mm-on-surface">MeetingMind</h1>
              <span className="text-[10px] font-medium tracking-widest text-mm-primary uppercase opacity-70">Powered by Google Gemini</span>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 mt-6 px-3 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.view}
              onClick={() => setActiveView(item.view)}
              className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl w-full text-left transition-colors duration-200 ${
                activeView === item.view
                  ? "text-mm-accent font-semibold border-r-2 border-mm-accent bg-mm-surface-container"
                  : "text-mm-on-surface-variant hover:bg-mm-surface-container hover:text-mm-on-surface"
              }`}
            >
              <span className="material-symbols-outlined">{item.icon}</span>
              <span className="text-sm tracking-tight">{item.label}</span>
            </button>
          ))}

          {/* Past Meetings */}
          <div className="pt-8 pb-2 px-4">
            <span className="text-[10px] font-bold text-mm-outline tracking-[0.15em] uppercase">Past Meetings</span>
          </div>
          <div className="space-y-0.5 max-h-48 overflow-y-auto">
            {pastMeetings.length === 0 && (
              <p className="text-xs text-mm-on-surface-variant px-4 py-2">No meetings yet</p>
            )}
            {pastMeetings.slice(0, 5).map((m) => (
              <button
                key={m.id}
                onClick={() => handleSelectMeeting(m)}
                className={`flex flex-col px-4 py-3 hover:bg-mm-surface-container rounded-xl transition-all w-full text-left ${
                  selectedMeeting?.id === m.id ? "bg-mm-surface-container" : ""
                }`}
              >
                <span className="text-mm-on-surface text-sm font-medium truncate w-full">{m.title}</span>
                <span className="text-mm-on-surface-variant text-[11px]">
                  {new Date(m.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                </span>
              </button>
            ))}
          </div>
        </nav>

        {/* Footer */}
        <div className="px-3 pb-8 space-y-1">
          <button onClick={() => setShowUpgrade(true)} className="w-full p-4 mb-4 rounded-2xl bg-mm-surface-container-high border-t border-mm-surface-bright/10 text-left hover:bg-mm-surface-bright transition-colors">
            <p className="text-xs text-mm-on-surface-variant leading-relaxed">Boost your workflow with <span className="text-mm-primary font-semibold">Pro</span></p>
          </button>
          <button onClick={() => setShowAccount(true)} className="flex items-center gap-3 px-3 py-2 text-mm-on-surface-variant hover:text-mm-on-surface transition-colors w-full">
            <span className="material-symbols-outlined">account_circle</span>
            <span className="text-sm">Account</span>
          </button>
          <button onClick={() => setShowHelp(true)} className="flex items-center gap-3 px-3 py-2 text-mm-on-surface-variant hover:text-mm-on-surface transition-colors w-full">
            <span className="material-symbols-outlined">help_outline</span>
            <span className="text-sm">Help</span>
          </button>
        </div>
      </aside>

      {/* ── Main Workspace ── */}
      <main className="ml-64 flex-1 flex flex-col bg-mm-surface-container-low min-h-screen relative">
        {/* Header */}
        <header className="flex justify-between items-center w-full px-8 h-16 sticky top-0 z-30 bg-mm-surface-container-low/60 backdrop-blur-xl shadow-[0_40px_40px_rgba(189,194,255,0.06)]">
          <div className="flex items-center gap-8">
            <h2 className="text-lg font-black text-mm-on-surface tracking-tight capitalize">
              {activeView === "dashboard" ? "Active Workspace" : activeView === "library" ? "Team Library" : activeView}
            </h2>
            <nav className="hidden md:flex items-center gap-6">
              {(["recent", "favorites", "shared"] as Tab[]).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`text-sm font-medium pb-1 capitalize transition-all ${
                    activeTab === tab
                      ? "text-mm-accent border-b-2 border-mm-accent"
                      : "text-mm-on-surface-variant hover:text-mm-on-surface"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-4">
            <div className="relative hidden lg:block">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-mm-outline text-lg">search</span>
              <input
                className="bg-mm-surface-container-lowest border-none rounded-xl pl-10 pr-4 py-2 text-sm text-mm-on-surface w-64 focus:ring-1 focus:ring-mm-primary outline-none transition-all"
                placeholder="Search insights..."
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <button onClick={() => setShowNotifications(!showNotifications)} className="p-2 text-mm-on-surface-variant hover:text-mm-on-surface transition-colors relative">
              <span className="material-symbols-outlined">notifications</span>
              {pastMeetings.length > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 bg-mm-accent rounded-full"></span>
              )}
            </button>
            <button onClick={() => setShowAccount(true)} className="w-8 h-8 rounded-full bg-mm-surface-container-high flex items-center justify-center border border-mm-outline-variant overflow-hidden hover:border-mm-primary transition-colors">
              <span className="material-symbols-outlined text-mm-on-surface-variant text-lg">person</span>
            </button>
          </div>
        </header>

        {/* ── View Content ── */}
        <div className="flex-1 p-8 overflow-hidden">

          {/* DASHBOARD VIEW */}
          {activeView === "dashboard" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 h-full">
              {/* Input Panel */}
              <section className="bg-mm-surface-container rounded-2xl p-8 flex flex-col shadow-lg overflow-hidden border-t border-mm-surface-bright/5">
                <div className="flex items-center justify-between mb-6">
                  <div className="flex gap-2 flex-wrap">
                    {SAMPLE_TRANSCRIPTS.map((s) => (
                      <button
                        key={s.label}
                        onClick={() => setTranscript(s.text)}
                        className="px-3 py-1 rounded-lg bg-mm-surface-container-high text-mm-on-surface-variant text-[11px] font-bold tracking-wider uppercase border border-mm-outline-variant/10 hover:text-mm-primary hover:border-mm-primary/30 transition-colors"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  {transcript && (
                    <div className="flex items-center gap-2 text-mm-on-surface-variant shrink-0">
                      <span className="material-symbols-outlined text-sm">schedule</span>
                      <span className="text-xs font-mono">{transcript.length.toLocaleString()} chars</span>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto pr-2">
                  {transcript ? (
                    <div className="space-y-4">
                      <h1 className="text-2xl font-bold tracking-tight text-mm-on-surface">
                        {selectedMeeting?.title || "New Meeting Transcript"}
                      </h1>
                      <div className="space-y-3">
                        {transcript.split("\n\n").map((block, i) => {
                          const speakerMatch = block.match(/^(.+?):\s/);
                          return (
                            <div key={i} className="space-y-2">
                              {speakerMatch && (
                                <div className="flex items-center gap-3">
                                  <div className="w-6 h-6 rounded-md bg-mm-primary-container/20 flex items-center justify-center">
                                    <span className="material-symbols-outlined text-mm-primary text-xs" style={{ fontVariationSettings: "'FILL' 1" }}>person</span>
                                  </div>
                                  <span className="text-xs font-bold tracking-wider text-mm-outline uppercase">{speakerMatch[1]}</span>
                                </div>
                              )}
                              <p className="text-mm-on-surface-variant leading-relaxed text-sm">
                                {speakerMatch ? block.slice(speakerMatch[0].length) : block}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full text-center gap-4">
                      <span className="material-symbols-outlined text-6xl text-mm-outline-variant">mic_none</span>
                      <p className="text-mm-on-surface-variant text-lg">Paste a meeting transcript or upload a file</p>
                      <p className="text-mm-outline text-sm">Click a sample above to try it out</p>
                    </div>
                  )}
                </div>

                {/* Editable textarea toggle */}
                <div className="mt-4">
                  <textarea
                    className="w-full bg-mm-surface-container-lowest border border-mm-outline-variant/20 rounded-xl px-4 py-3 text-sm text-mm-on-surface resize-none focus:ring-1 focus:ring-mm-primary outline-none font-mono"
                    placeholder="Paste your transcript here... (or click a sample above)"
                    rows={3}
                    value={transcript}
                    onChange={(e) => setTranscript(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        handleSubmit();
                      }
                    }}
                    disabled={isLoading}
                  />
                </div>

                <div className="mt-4 flex items-center gap-4">
                  <button
                    onClick={handleSubmit}
                    disabled={!transcript.trim() || isLoading}
                    className="flex-1 primary-gradient text-mm-on-primary font-bold py-4 rounded-2xl flex items-center justify-center gap-2 shadow-2xl active:scale-[0.98] transition-transform disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoading ? (
                      <>
                        <div className="w-5 h-5 border-2 border-mm-on-primary/30 border-t-mm-on-primary rounded-full animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>bolt</span>
                        Summarize Meeting
                      </>
                    )}
                  </button>
                  <input ref={fileInputRef} type="file" accept=".txt,.md,.text" onChange={handleFileUpload} className="hidden" />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-14 h-14 rounded-2xl bg-mm-surface-container-high border border-mm-outline-variant/20 flex items-center justify-center text-mm-on-surface hover:bg-mm-surface-bright transition-colors"
                    title="Upload transcript file"
                  >
                    <span className="material-symbols-outlined">upload_file</span>
                  </button>
                  {transcript && (
                    <button
                      onClick={handleNewMeeting}
                      className="w-14 h-14 rounded-2xl bg-mm-surface-container-high border border-mm-outline-variant/20 flex items-center justify-center text-mm-on-surface hover:bg-mm-surface-bright transition-colors"
                      title="Clear all"
                    >
                      <span className="material-symbols-outlined">delete_sweep</span>
                    </button>
                  )}
                </div>
              </section>

              {/* Output Panel */}
              <section className="bg-mm-surface-container rounded-2xl p-8 flex flex-col shadow-lg overflow-hidden border-t border-mm-surface-bright/5">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-xs font-bold tracking-[0.2em] text-mm-outline uppercase">AI Insights Engine</h3>
                  {summary && !isLoading && (
                    <div className="flex items-center gap-1">
                      <button onClick={handleCopy} className="p-2 rounded-lg hover:bg-mm-surface-container-high text-mm-on-surface-variant transition-colors" title="Copy to clipboard">
                        <span className="material-symbols-outlined text-[20px]">{copied ? "check" : "content_copy"}</span>
                      </button>
                      <button onClick={handleDownload} className="p-2 rounded-lg hover:bg-mm-surface-container-high text-mm-on-surface-variant transition-colors" title="Download Markdown">
                        <span className="material-symbols-outlined text-[20px]">description</span>
                      </button>
                      <button onClick={handleShare} className="p-2 rounded-lg hover:bg-mm-surface-container-high text-mm-on-surface-variant transition-colors" title="Share summary">
                        <span className="material-symbols-outlined text-[20px]">share</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto pr-4">
                  {!summary && !isLoading && (
                    <div className="flex flex-col items-center justify-center h-full text-center gap-4">
                      <span className="material-symbols-outlined text-6xl text-mm-outline-variant">auto_awesome</span>
                      <p className="text-mm-on-surface-variant text-lg">AI summary will appear here</p>
                      <p className="text-mm-outline text-sm">Click &quot;Summarize Meeting&quot; to generate insights</p>
                    </div>
                  )}
                  {isLoading && !summary && (
                    <div className="flex flex-col items-center justify-center h-full gap-4">
                      <div className="w-12 h-12 border-3 border-mm-primary/20 border-t-mm-primary rounded-full animate-spin" />
                      <p className="text-mm-on-surface-variant">Analyzing transcript with AI...</p>
                      <div className="flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-mm-primary animate-pulse" />
                        <span className="text-sm italic text-mm-outline">Processing meeting content...</span>
                      </div>
                    </div>
                  )}
                  {summary && (
                    <div className="prose-meeting animate-fade-in">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{summary}</ReactMarkdown>
                      {isLoading && (
                        <span className="inline-block h-5 w-1.5 animate-pulse bg-mm-primary ml-0.5 rounded-full" />
                      )}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* RECORDINGS VIEW */}
          {activeView === "recordings" && (
            <div className="max-w-4xl mx-auto animate-fade-in">
              <div className="flex items-center justify-between mb-8">
                <h2 className="text-2xl font-bold text-mm-on-surface">All Recordings</h2>
                <span className="text-sm text-mm-on-surface-variant">{filteredMeetings.length} meetings</span>
              </div>
              {filteredMeetings.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                  <span className="material-symbols-outlined text-6xl text-mm-outline-variant">mic_none</span>
                  <p className="text-mm-on-surface-variant">No recordings yet. Summarize a meeting to see it here.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredMeetings.map((m) => (
                    <div key={m.id} className="bg-mm-surface-container rounded-2xl p-6 flex items-center justify-between hover:bg-mm-surface-container-high transition-colors group border-t border-mm-surface-bright/5">
                      <button onClick={() => handleSelectMeeting(m)} className="flex-1 text-left">
                        <h3 className="text-mm-on-surface font-semibold">{m.title}</h3>
                        <p className="text-mm-on-surface-variant text-sm mt-1 line-clamp-1">{m.transcript_preview}</p>
                        <div className="flex items-center gap-4 mt-2">
                          <span className="text-xs text-mm-outline">{new Date(m.created_at).toLocaleDateString()}</span>
                          {m.action_items && <span className="text-xs text-mm-tertiary">{m.action_items.length} action items</span>}
                        </div>
                      </button>
                      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => toggleFavorite(m.id)} className="p-2 rounded-lg hover:bg-mm-surface-bright text-mm-on-surface-variant transition-colors" title="Toggle favorite">
                          <span className="material-symbols-outlined" style={{ fontVariationSettings: favorites.has(m.id) ? "'FILL' 1" : "'FILL' 0" }}>
                            {favorites.has(m.id) ? "star" : "star_border"}
                          </span>
                        </button>
                        <button onClick={() => handleSelectMeeting(m)} className="p-2 rounded-lg hover:bg-mm-surface-bright text-mm-on-surface-variant transition-colors" title="View summary">
                          <span className="material-symbols-outlined">visibility</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TEAM LIBRARY VIEW */}
          {activeView === "library" && (
            <div className="max-w-4xl mx-auto animate-fade-in">
              <div className="flex items-center justify-between mb-8">
                <h2 className="text-2xl font-bold text-mm-on-surface">Team Library</h2>
                <span className="text-sm text-mm-on-surface-variant">Shared summaries & templates</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Templates */}
                {SAMPLE_TRANSCRIPTS.map((s) => (
                  <div key={s.label} className="bg-mm-surface-container rounded-2xl p-6 border-t border-mm-surface-bright/5 hover:bg-mm-surface-container-high transition-colors">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-mm-primary-container/20 flex items-center justify-center">
                        <span className="material-symbols-outlined text-mm-primary">description</span>
                      </div>
                      <div>
                        <h3 className="text-mm-on-surface font-semibold text-sm">{s.label}</h3>
                        <p className="text-mm-outline text-xs">Template</p>
                      </div>
                    </div>
                    <p className="text-mm-on-surface-variant text-sm line-clamp-2 mb-4">{s.text.slice(0, 120)}...</p>
                    <button
                      onClick={() => { setTranscript(s.text); setActiveView("dashboard"); }}
                      className="text-sm text-mm-primary font-medium hover:underline"
                    >
                      Use this template &rarr;
                    </button>
                  </div>
                ))}
                {/* Favorites */}
                {pastMeetings.filter((m) => favorites.has(m.id)).map((m) => (
                  <div key={m.id} className="bg-mm-surface-container rounded-2xl p-6 border-t border-mm-surface-bright/5 hover:bg-mm-surface-container-high transition-colors">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-mm-tertiary/10 flex items-center justify-center">
                        <span className="material-symbols-outlined text-mm-tertiary" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
                      </div>
                      <div>
                        <h3 className="text-mm-on-surface font-semibold text-sm">{m.title}</h3>
                        <p className="text-mm-outline text-xs">{new Date(m.created_at).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <p className="text-mm-on-surface-variant text-sm line-clamp-2 mb-4">{m.transcript_preview}</p>
                    <button
                      onClick={() => handleSelectMeeting(m)}
                      className="text-sm text-mm-primary font-medium hover:underline"
                    >
                      View summary &rarr;
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* INSIGHTS VIEW */}
          {activeView === "insights" && (
            <div className="max-w-4xl mx-auto animate-fade-in">
              <h2 className="text-2xl font-bold text-mm-on-surface mb-8">Insights</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
                <div className="bg-mm-surface-container rounded-2xl p-6 border-t border-mm-surface-bright/5">
                  <p className="text-[10px] text-mm-tertiary font-bold tracking-widest uppercase mb-2">Total Meetings</p>
                  <p className="text-4xl font-bold text-mm-on-surface">{pastMeetings.length}</p>
                  <p className="text-xs text-mm-on-surface-variant mt-1">Summarized meetings</p>
                </div>
                <div className="bg-mm-surface-container rounded-2xl p-6 border-t border-mm-surface-bright/5">
                  <p className="text-[10px] text-mm-primary font-bold tracking-widest uppercase mb-2">Action Items</p>
                  <p className="text-4xl font-bold text-mm-on-surface">{totalActionItems}</p>
                  <p className="text-xs text-mm-on-surface-variant mt-1">Total action items tracked</p>
                </div>
                <div className="bg-mm-surface-container rounded-2xl p-6 border-t border-mm-surface-bright/5">
                  <p className="text-[10px] text-mm-error font-bold tracking-widest uppercase mb-2">Avg per Meeting</p>
                  <p className="text-4xl font-bold text-mm-on-surface">
                    {pastMeetings.length > 0 ? (totalActionItems / pastMeetings.length).toFixed(1) : "0"}
                  </p>
                  <p className="text-xs text-mm-on-surface-variant mt-1">Action items per meeting</p>
                </div>
              </div>
              {/* Recent activity */}
              <h3 className="text-lg font-bold text-mm-on-surface mb-4">Recent Activity</h3>
              <div className="space-y-3">
                {pastMeetings.slice(0, 8).map((m) => (
                  <div key={m.id} className="flex items-center gap-4 p-4 bg-mm-surface-container rounded-xl border-t border-mm-surface-bright/5">
                    <div className="w-10 h-10 rounded-xl bg-mm-primary-container/20 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-mm-primary text-lg">summarize</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-mm-on-surface text-sm font-medium truncate">{m.title}</p>
                      <p className="text-mm-on-surface-variant text-xs">{m.action_items?.length || 0} action items</p>
                    </div>
                    <span className="text-xs text-mm-outline shrink-0">{new Date(m.created_at).toLocaleDateString()}</span>
                  </div>
                ))}
                {pastMeetings.length === 0 && (
                  <p className="text-mm-on-surface-variant text-sm text-center py-10">No data yet. Summarize meetings to see insights.</p>
                )}
              </div>
            </div>
          )}

          {/* SETTINGS VIEW */}
          {activeView === "settings" && (
            <div className="max-w-2xl mx-auto animate-fade-in">
              <h2 className="text-2xl font-bold text-mm-on-surface mb-8">Settings</h2>
              <div className="space-y-6">
                {/* Model */}
                <div className="bg-mm-surface-container rounded-2xl p-6 border-t border-mm-surface-bright/5">
                  <h3 className="text-sm font-bold text-mm-on-surface mb-4 flex items-center gap-2">
                    <span className="material-symbols-outlined text-mm-primary">smart_toy</span>
                    AI Model
                  </h3>
                  <select
                    value={settingsModel}
                    onChange={(e) => { setSettingsModel(e.target.value); showToast("Model preference saved"); }}
                    className="w-full bg-mm-surface-container-lowest border border-mm-outline-variant/20 rounded-xl px-4 py-3 text-sm text-mm-on-surface outline-none focus:ring-1 focus:ring-mm-primary"
                  >
                    <option value="gemini-2.5-flash">Gemini 2.5 Flash (Fast)</option>
                    <option value="gemini-2.5-pro">Gemini 2.5 Pro (Powerful)</option>
                  </select>
                </div>
                {/* Theme */}
                <div className="bg-mm-surface-container rounded-2xl p-6 border-t border-mm-surface-bright/5">
                  <h3 className="text-sm font-bold text-mm-on-surface mb-4 flex items-center gap-2">
                    <span className="material-symbols-outlined text-mm-primary">palette</span>
                    Appearance
                  </h3>
                  <div className="flex gap-3">
                    {["dark", "light", "system"].map((t) => (
                      <button
                        key={t}
                        onClick={() => { setSettingsTheme(t); showToast(`Theme set to ${t}`); }}
                        className={`flex-1 py-3 rounded-xl text-sm font-medium capitalize transition-colors ${
                          settingsTheme === t
                            ? "bg-mm-primary text-mm-on-primary"
                            : "bg-mm-surface-container-high text-mm-on-surface-variant hover:text-mm-on-surface"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Auto-save */}
                <div className="bg-mm-surface-container rounded-2xl p-6 border-t border-mm-surface-bright/5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-mm-on-surface flex items-center gap-2">
                        <span className="material-symbols-outlined text-mm-primary">save</span>
                        Auto-save summaries
                      </h3>
                      <p className="text-xs text-mm-on-surface-variant mt-1">Automatically save generated summaries to Supabase</p>
                    </div>
                    <button
                      onClick={() => { setSettingsAutoSave(!settingsAutoSave); showToast(settingsAutoSave ? "Auto-save disabled" : "Auto-save enabled"); }}
                      className={`w-12 h-6 rounded-full transition-colors relative ${settingsAutoSave ? "bg-mm-primary" : "bg-mm-outline-variant"}`}
                    >
                      <div className={`w-5 h-5 rounded-full bg-white absolute top-0.5 transition-transform ${settingsAutoSave ? "translate-x-6" : "translate-x-0.5"}`} />
                    </button>
                  </div>
                </div>
                {/* Database */}
                <div className="bg-mm-surface-container rounded-2xl p-6 border-t border-mm-surface-bright/5">
                  <h3 className="text-sm font-bold text-mm-on-surface mb-3 flex items-center gap-2">
                    <span className="material-symbols-outlined text-mm-primary">database</span>
                    Database
                  </h3>
                  <div className="flex items-center gap-3">
                    <div className={`w-2.5 h-2.5 rounded-full ${isConfigured ? "bg-green-500" : "bg-mm-error"}`} />
                    <span className="text-sm text-mm-on-surface-variant">{isConfigured ? "Supabase connected" : "Supabase not configured"}</span>
                  </div>
                  {!isConfigured && <p className="text-xs text-mm-outline mt-2">Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local</p>}
                </div>
                {/* Keyboard shortcuts */}
                <div className="bg-mm-surface-container rounded-2xl p-6 border-t border-mm-surface-bright/5">
                  <h3 className="text-sm font-bold text-mm-on-surface mb-4 flex items-center gap-2">
                    <span className="material-symbols-outlined text-mm-primary">keyboard</span>
                    Keyboard Shortcuts
                  </h3>
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between text-mm-on-surface-variant">
                      <span>Summarize meeting</span>
                      <kbd className="px-2 py-0.5 rounded bg-mm-surface-container-high text-mm-on-surface text-xs">Ctrl + Enter</kbd>
                    </div>
                    <div className="flex justify-between text-mm-on-surface-variant">
                      <span>New meeting</span>
                      <kbd className="px-2 py-0.5 rounded bg-mm-surface-container-high text-mm-on-surface text-xs">FAB button (+)</kbd>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FAB */}
        <button
          onClick={handleNewMeeting}
          className="fixed bottom-10 right-10 w-16 h-16 rounded-full primary-gradient text-mm-on-primary shadow-[0_20px_50px_rgba(189,194,255,0.3)] flex items-center justify-center group hover:scale-110 active:scale-95 transition-all z-50"
          title="New meeting"
        >
          <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>add</span>
        </button>
      </main>

      {/* ── Modals ── */}

      {/* Notifications Panel */}
      {showNotifications && (
        <div className="fixed inset-0 z-50" onClick={() => setShowNotifications(false)}>
          <div className="absolute right-72 top-16 w-80 bg-mm-surface-container-high rounded-2xl shadow-2xl border border-mm-outline-variant/20 p-6 animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-mm-on-surface mb-4">Notifications</h3>
            {pastMeetings.length === 0 ? (
              <p className="text-sm text-mm-on-surface-variant">No new notifications</p>
            ) : (
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {pastMeetings.slice(0, 5).map((m) => (
                  <button key={m.id} onClick={() => { handleSelectMeeting(m); setShowNotifications(false); }} className="flex items-start gap-3 w-full text-left hover:bg-mm-surface-bright p-2 rounded-lg transition-colors">
                    <span className="material-symbols-outlined text-mm-primary text-lg mt-0.5">summarize</span>
                    <div>
                      <p className="text-sm text-mm-on-surface">{m.title}</p>
                      <p className="text-xs text-mm-outline">{new Date(m.created_at).toLocaleDateString()}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Help Modal */}
      {showHelp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowHelp(false)}>
          <div className="bg-mm-surface-container-high rounded-2xl shadow-2xl p-8 max-w-md w-full mx-4 animate-fade-in border border-mm-outline-variant/20" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-mm-on-surface">Help & Support</h3>
              <button onClick={() => setShowHelp(false)} className="text-mm-on-surface-variant hover:text-mm-on-surface"><span className="material-symbols-outlined">close</span></button>
            </div>
            <div className="space-y-4 text-sm text-mm-on-surface-variant">
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-mm-primary">bolt</span>
                <div><p className="text-mm-on-surface font-medium">Quick Start</p><p>Paste a transcript or click a sample tag, then hit &quot;Summarize Meeting&quot;</p></div>
              </div>
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-mm-tertiary">upload_file</span>
                <div><p className="text-mm-on-surface font-medium">File Upload</p><p>Upload .txt or .md files using the upload button</p></div>
              </div>
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-mm-secondary">keyboard</span>
                <div><p className="text-mm-on-surface font-medium">Keyboard Shortcut</p><p>Press Ctrl+Enter to quickly summarize</p></div>
              </div>
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-mm-error">star</span>
                <div><p className="text-mm-on-surface font-medium">Favorites</p><p>Star meetings in Recordings to save them to your library</p></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Account Modal */}
      {showAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowAccount(false)}>
          <div className="bg-mm-surface-container-high rounded-2xl shadow-2xl p-8 max-w-sm w-full mx-4 animate-fade-in border border-mm-outline-variant/20" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-mm-on-surface">Account</h3>
              <button onClick={() => setShowAccount(false)} className="text-mm-on-surface-variant hover:text-mm-on-surface"><span className="material-symbols-outlined">close</span></button>
            </div>
            <div className="flex flex-col items-center gap-4 mb-6">
              <div className="w-16 h-16 rounded-full bg-mm-primary-container flex items-center justify-center">
                <span className="material-symbols-outlined text-mm-primary text-3xl">person</span>
              </div>
              <div className="text-center">
                <p className="text-mm-on-surface font-semibold">MeetingMind User</p>
                <p className="text-xs text-mm-on-surface-variant">Free Plan</p>
              </div>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between p-3 bg-mm-surface-container rounded-xl">
                <span className="text-mm-on-surface-variant">Meetings summarized</span>
                <span className="text-mm-on-surface font-medium">{pastMeetings.length}</span>
              </div>
              <div className="flex justify-between p-3 bg-mm-surface-container rounded-xl">
                <span className="text-mm-on-surface-variant">Action items tracked</span>
                <span className="text-mm-on-surface font-medium">{totalActionItems}</span>
              </div>
              <div className="flex justify-between p-3 bg-mm-surface-container rounded-xl">
                <span className="text-mm-on-surface-variant">Database</span>
                <span className={`font-medium ${isConfigured ? "text-green-400" : "text-mm-error"}`}>{isConfigured ? "Connected" : "Not configured"}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upgrade Modal */}
      {showUpgrade && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowUpgrade(false)}>
          <div className="bg-mm-surface-container-high rounded-2xl shadow-2xl p-8 max-w-sm w-full mx-4 animate-fade-in border border-mm-outline-variant/20" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-mm-on-surface">Upgrade to Pro</h3>
              <button onClick={() => setShowUpgrade(false)} className="text-mm-on-surface-variant hover:text-mm-on-surface"><span className="material-symbols-outlined">close</span></button>
            </div>
            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-2xl primary-gradient flex items-center justify-center mx-auto mb-4">
                <span className="material-symbols-outlined text-mm-on-primary text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>workspace_premium</span>
              </div>
              <p className="text-3xl font-bold text-mm-on-surface">$9<span className="text-sm font-normal text-mm-on-surface-variant">/month</span></p>
            </div>
            <ul className="space-y-3 mb-6 text-sm text-mm-on-surface-variant">
              <li className="flex items-center gap-2"><span className="material-symbols-outlined text-mm-primary text-lg">check_circle</span>Unlimited meeting summaries</li>
              <li className="flex items-center gap-2"><span className="material-symbols-outlined text-mm-primary text-lg">check_circle</span>Advanced AI model (Gemini Pro)</li>
              <li className="flex items-center gap-2"><span className="material-symbols-outlined text-mm-primary text-lg">check_circle</span>Team collaboration features</li>
              <li className="flex items-center gap-2"><span className="material-symbols-outlined text-mm-primary text-lg">check_circle</span>Priority support</li>
            </ul>
            <button onClick={() => { setShowUpgrade(false); showToast("Coming soon!"); }} className="w-full primary-gradient text-mm-on-primary font-bold py-3 rounded-2xl active:scale-[0.98] transition-transform">
              Upgrade Now
            </button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] bg-mm-surface-container-highest text-mm-on-surface px-6 py-3 rounded-2xl shadow-2xl border border-mm-outline-variant/20 animate-fade-in flex items-center gap-2">
          <span className="material-symbols-outlined text-mm-primary text-lg">check_circle</span>
          {toastMessage}
        </div>
      )}
    </div>
  );
}
