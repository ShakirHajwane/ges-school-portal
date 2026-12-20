import React, { useState, useRef, useEffect } from "react";
import { httpsCallable } from "firebase/functions";
import {
  Sparkles,
  Send,
  Bot,
  User,
  Copy,
  Check,
  Terminal,
  Code2,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { functions } from "../../firebase";
import { useNotifications } from "../../contexts/NotificationContext";
import { PageHeader, StatusBadge } from "../ui";
import { ConfirmDialog } from "../shared/UIBits";

const QUICK_PROMPTS = [
  {
    label: "Python Loops Lab Task",
    prompt:
      "Generate a beginner-friendly practical lab assignment on Python 'for' and 'while' loops suitable for Class 9 students with starter code and expected output.",
  },
  {
    label: "Explain SQL JOINs",
    prompt:
      "Explain SQL INNER JOIN vs LEFT JOIN with simple high school student-friendly database tables and sample queries.",
  },
  {
    label: "HTML/CSS Form Challenge",
    prompt:
      "Create a 30-minute student lab challenge to design a clean school admission registration form in HTML and CSS.",
  },
  {
    label: "Debug Common Python Bugs",
    prompt:
      "What are the 5 most frequent syntax and indentation errors beginner students make in Python, and how should a teacher guide them to spot the fix?",
  },
];

export default function ITGeminiAssistant({ profile }) {
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "assistant",
      content: `Hello **${profile?.name || "Teacher"}**! I am your dedicated **G.E.S. I.T. & Computer Science Teaching Assistant**.\n\nI can help you with:\n- Drafting practical lab assignments (Python, HTML/CSS, SQL, Scratch)\n- Debugging student code snippets\n- Breaking down complex computer science concepts for Class 1 to 10\n- Generating step-by-step practical demonstration solutions\n\nHow can I assist your laboratory session today?`,
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const scrollRef = useRef(null);
  const { pushToast } = useNotifications();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const handleCopy = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    pushToast("Copied", "Text copied to clipboard.", "success");
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleSend = async (userText = null) => {
    const promptToSend = (typeof userText === "string" ? userText : input).trim();
    if (!promptToSend || loading) return;

    const userMessage = { id: String(Date.now()), role: "user", content: promptToSend };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);

    try {
      const contents = messages
        .filter((m) => m.id !== "welcome")
        .concat(userMessage)
        .map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }));

      const systemInstruction = {
        parts: [
          {
            text: "You are an expert Computer Science, Information Technology, and Coding instructor assisting high school teachers (Classes 1 through 10) at Gowalkot Education Society (G.E.S.). Provide clear, concise, syllabus-compliant coding examples, lab exercises, debugging tips, and practical solutions. Format all code blocks with clean Markdown syntax and specify the language tag (e.g. ```python, ```html, ```sql).",
          },
        ],
      };

      const askGemini = httpsCallable(functions, "askITGeminiAssistant");
      const result = await askGemini({ contents, systemInstruction });
      const replyText = result.data.reply;

      setMessages((prev) => [
        ...prev,
        { id: String(Date.now() + 1), role: "assistant", content: replyText },
      ]);
    } catch (err) {
      console.error("Gemini Assistant Error:", err);
      setMessages((prev) => [
        ...prev,
        {
          id: String(Date.now() + 1),
          role: "assistant",
          content: `**Connection Error:** ${err.message}`,
        },
      ]);
      pushToast("Error", err.message || "Could not reach Gemini service.", "error");
    } finally {
      setLoading(false);
    }
  };

  const confirmResetChat = () => {
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        content: `Conversation reset. Ready for your next lesson plan, lab task, or coding query!`,
      },
    ]);
    setShowResetConfirm(false);
  };

  const renderInlineMarkdown = (text, isMe = false) => {
    const lines = text.split("\n");
    return lines.map((line, lineIdx) => {
      const segments = line.split(/(\*\*.*?\*\*)/g);
      return (
        <React.Fragment key={lineIdx}>
          {segments.map((seg, segIdx) => {
            if (seg.startsWith("**") && seg.endsWith("**")) {
              return (
                <strong
                  key={segIdx}
                  className={`font-semibold ${isMe ? "text-white" : "text-slate-900 dark:text-white"}`}
                >
                  {seg.slice(2, -2)}
                </strong>
              );
            }
            const codeParts = seg.split(/(`.*?`)/g);
            return codeParts.map((cp, cpIdx) => {
              if (cp.startsWith("`") && cp.endsWith("`")) {
                return (
                  <code
                    key={cpIdx}
                    className={`px-1.5 py-0.5 rounded font-mono text-xs border ${
                      isMe
                        ? "bg-white/20 text-white border-white/25"
                        : "bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {cp.slice(1, -1)}
                  </code>
                );
              }
              return cp;
            });
          })}
          {lineIdx < lines.length - 1 && "\n"}
        </React.Fragment>
      );
    });
  };

  const renderFormattedContent = (content, msgIdx, isMe = false) => {
    const parts = content.split(/(```[\w-]*\n[\s\S]*?```)/g);

    return parts.map((part, i) => {
      if (part.startsWith("```")) {
        const match = part.match(/^```([\w-]*)\n([\s\S]*?)```$/);
        const lang = match && match[1] ? match[1] : "code";
        const code = match ? match[2].trim() : part.slice(3, -3).trim();
        const copyKey = `${msgIdx}-${i}`;

        return (
          <div
            key={i}
            className="my-3 rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950 font-mono text-xs"
          >
            <div className="flex items-center justify-between px-3.5 py-2 bg-slate-900 border-b border-slate-800 text-slate-400">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
                <Terminal size={12} /> {lang}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(code, copyKey)}
                className="flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-white transition-colors"
              >
                {copiedKey === copyKey ? (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <Check size={12} /> Copied
                  </span>
                ) : (
                  <span className="flex items-center gap-1">
                    <Copy size={12} /> Copy Code
                  </span>
                )}
              </button>
            </div>
            <pre className="p-3.5 overflow-x-auto text-emerald-400 scroll-thin leading-relaxed">
              <code>{code}</code>
            </pre>
          </div>
        );
      }

      return (
        <div key={i} className="leading-relaxed whitespace-pre-wrap">
          {renderInlineMarkdown(part, isMe)}
        </div>
      );
    });
  };

  return (
    <div className="space-y-5 animate-in fade-in pb-12">
      <PageHeader
        title="I.T. Copilot & Curriculum Assistant"
        subtitle="Generate practical lab assignments, debug student code snippets, and prepare technical walkthroughs."
        badge={
          <StatusBadge tone="violet" icon={Sparkles} dot>
            Exclusive I.T. Faculty AI
          </StatusBadge>
        }
        actions={
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="btn-secondary h-10 text-xs"
          >
            <RotateCcw size={15} /> New Conversation
          </button>
        }
      />

      {/* Quick Starter Prompt Chips */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((qp, i) => (
          <button
            key={i}
            type="button"
            onClick={() => handleSend(qp.prompt)}
            disabled={loading}
            className="px-3.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Code2 size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
            {qp.label}
          </button>
        ))}
      </div>

      {/* Chat Workspace */}
      <div className="surface-card flex flex-col h-[64vh] min-h-[460px] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-850/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 flex items-center justify-center">
              <Bot size={16} />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                Gemini I.T. Instructor
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Syllabus-aligned Classes 1–10 assistant
              </p>
            </div>
          </div>
          <StatusBadge tone="violet" dot>
            {loading ? "Thinking" : "Ready"}
          </StatusBadge>
        </div>

        {/* Messages Feed */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto scroll-thin p-5 space-y-4 bg-slate-50/40 dark:bg-slate-950/30"
        >
          {messages.map((m, idx) => {
            const isMe = m.role === "user";

            return (
              <div
                key={m.id || idx}
                className={`flex gap-3 max-w-[92%] md:max-w-[80%] ${
                  isMe ? "ml-auto flex-row-reverse" : "mr-auto"
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white ${
                    isMe
                      ? "bg-indigo-600"
                      : "bg-slate-800 dark:bg-slate-700 border border-slate-700"
                  }`}
                >
                  {isMe ? <User size={15} /> : <Bot size={15} />}
                </div>

                <div className="space-y-1.5 min-w-0 flex-1">
                  <div
                    className={`px-4 py-3 rounded-xl text-sm break-words ${
                      isMe
                        ? "bg-indigo-600 text-white rounded-tr-xs"
                        : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-xs shadow-2xs"
                    }`}
                  >
                    {renderFormattedContent(m.content, idx, isMe)}
                  </div>

                  {!isMe && (
                    <div className="flex items-center gap-2 pl-1">
                      <button
                        type="button"
                        onClick={() => handleCopy(m.content, `full-${idx}`)}
                        className="text-[11px] font-medium text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 flex items-center gap-1 transition-colors"
                      >
                        {copiedKey === `full-${idx}` ? (
                          <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <Check size={11} /> Copied
                          </span>
                        ) : (
                          <span className="flex items-center gap-1">
                            <Copy size={11} /> Copy Full Response
                          </span>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex items-center gap-3 mr-auto">
              <div className="w-8 h-8 rounded-lg bg-slate-800 dark:bg-slate-700 flex items-center justify-center text-white shrink-0">
                <Bot size={15} />
              </div>
              <div className="px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                <Loader2 size={14} className="animate-spin text-indigo-500" />
                Formulating lesson code &amp; recommendations...
              </div>
            </div>
          )}
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5 shrink-0"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229) && e.key === "Enter") {
                e.preventDefault();
              }
            }}
            placeholder="Ask a question, request code examples, or draft lab exercises..."
            disabled={loading}
            className="control-input flex-1"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="btn-primary h-10 px-4 shrink-0"
            aria-label="Send prompt"
          >
            <Send size={15} />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>

      <ConfirmDialog
        open={showResetConfirm}
        title="Start New Conversation?"
        description="This will clear the current chat history with the I.T. Assistant."
        confirmLabel="Reset Chat"
        tone="amber"
        onConfirm={confirmResetChat}
        onCancel={() => setShowResetConfirm(false)}
      />
    </div>
  );
}
