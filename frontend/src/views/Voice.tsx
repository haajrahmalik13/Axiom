import { useEffect, useState } from "react";
import { api, VoiceBlocked, type VoiceFeed, type VoiceKind, type VoicePost } from "../api";
import { Icon } from "../components/Icon";
import { cx } from "../components/ui";
import { postedAgo } from "../lib/time";
import "../styles/voice.css";

const KINDS: { id: VoiceKind; label: string; hint: string }[] = [
  { id: "idea", label: "Idea", hint: "Something that would make school better" },
  { id: "question", label: "Question", hint: "Ask other students" },
  { id: "kind", label: "Kind words", hint: "Thanks, shout-outs, good news" },
  { id: "app", label: "About this app", hint: "What PETHS Bulletin should do next" },
];
const LABEL: Record<VoiceKind, string> = { idea: "Idea", question: "Question", kind: "Kind words", app: "About the app" };
type Filter = "all" | VoiceKind;

export function Voice({ today }: { today: string }) {
  const [feed, setFeed] = useState<VoiceFeed | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [kind, setKind] = useState<VoiceKind>("idea");
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<{ tip: string; support: boolean } | null>(null);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [fresh, setFresh] = useState<string | null>(null);

  function load() {
    return api.voiceFeed(today).then(setFeed).catch((e: Error) => setError(e.message));
  }
  useEffect(() => { void load(); }, [today]); // eslint-disable-line react-hooks/exhaustive-deps

  const max = feed?.max_chars ?? 280;
  const left = feed?.left_today ?? 0;
  const length = text.trim().length;

  async function send() {
    if (busy || length < 4 || length > max) return;
    setBusy(true);
    setBlocked(null);
    setNotice("");
    try {
      const made = await api.voicePost(text.trim(), kind, today);
      setText("");
      setFresh(made.id);
      setNotice("Pinned! Everyone at Trudeau can see it now.");
      await load();
    } catch (e) {
      if (e instanceof VoiceBlocked) setBlocked({ tip: e.tip, support: e.support });
      else setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function update(post: VoicePost, change: Partial<VoicePost> | null) {
    setFeed((f) => f && { ...f, posts: change ? f.posts.map((p) => (p.id === post.id ? { ...p, ...change } : p)) : f.posts.filter((p) => p.id !== post.id) });
  }
  async function like(post: VoicePost) {
    update(post, { liked: !post.liked, likes: post.likes + (post.liked ? -1 : 1) });
    try { await api.voiceLike(post.id); } catch { update(post, { liked: post.liked, likes: post.likes }); }
  }
  async function report(post: VoicePost) {
    if (!window.confirm("Report this post? It disappears for you now, and posts with several reports are hidden for everyone.")) return;
    try { await api.voiceReport(post.id); update(post, null); } catch (e) { setNotice((e as Error).message); }
  }
  async function remove(post: VoicePost) {
    if (!window.confirm("Take down your post?")) return;
    try { await api.voiceDelete(post.id); update(post, null); } catch (e) { setNotice((e as Error).message); }
  }

  const posts = (feed?.posts ?? []).filter((p) => filter === "all" || p.kind === filter);

  return (
    <div className="view voice">
      <header className="voice-head">
        <div>
          <span className="voice-eyebrow"><Icon name="heart" size={15} />Student Voice</span>
          <h1 className="display">What’s on your mind, Trudeau?</h1>
          <p>Ideas, questions and kind words from students. Every post is anonymous and checked for kindness before it goes up.</p>
        </div>
      </header>

      <form className={cx("voice-compose", `is-${kind}`)} onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <span className="vc-tape" aria-hidden="true" />
        <div className="vc-kinds" role="radiogroup" aria-label="What kind of post">
          {KINDS.map((k) => (
            <button type="button" key={k.id} role="radio" aria-checked={kind === k.id} title={k.hint} className={`kind-${k.id}`} onClick={() => setKind(k.id)}>{k.label}</button>
          ))}
        </div>
        <textarea value={text} maxLength={max + 40} rows={3} disabled={busy || (!!feed && left === 0)}
          onChange={(e) => { setText(e.target.value); setBlocked(null); }}
          placeholder={kind === "question" ? "Does anyone know when the library closes on Fridays?" : kind === "kind" ? "Shout-out to whoever returned my water bottle ♥" : kind === "app" ? "It would be cool if the app could…" : "We should have a quiet room for studying at lunch"}
          aria-label="Your post" />
        {blocked && (
          <div className={cx("vc-blocked", blocked.support && "is-support")} role="alert">
            <Icon name={blocked.support ? "heart" : "pencil"} size={17} />
            <p>{blocked.tip}</p>
          </div>
        )}
        <div className="vc-foot">
          <span className={cx("vc-count", length > max && "is-over")}>{length}/{max}</span>
          <span className="vc-left">{!feed ? "" : left === 0 ? "You’ve posted 3 times today. Come back tomorrow." : `${left} of ${feed.per_day} posts left today`}</span>
          <button className="btn btn-primary" disabled={busy || length < 4 || length > max || left === 0}>
            {busy ? <><span className="study-spinner" aria-hidden="true" />Checking…</> : <><Icon name="pin" size={15} />Pin it</>}
          </button>
        </div>
        {notice && <p className="vc-notice" role="status">{notice}</p>}
      </form>

      <div className="rl-filters voice-filters" role="group" aria-label="Show posts">
        {(["all", "idea", "question", "kind", "app"] as Filter[]).map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === "all" ? "Everything" : LABEL[f]}</button>
        ))}
      </div>

      {error && <p className="study-fine is-error" role="alert">Couldn’t load the board: {error}</p>}
      {!feed && !error && <p className="study-fine" role="status">Loading the board…</p>}
      {feed && !posts.length && (
        <div className="voice-empty">
          <b>The board is empty{filter !== "all" ? " here" : ""}.</b>
          <span>Be the first to pin something. Posts stay up for a week.</span>
        </div>
      )}
      <ul className="voice-board">
        {posts.map((p, i) => (
          <li key={p.id} className={cx("voice-note", `kind-${p.kind}`, p.id === fresh && "is-fresh")} style={{ rotate: `${[-1.6, 1.2, -0.6, 1.8, -1.1, 0.7][i % 6]}deg` }}>
            <span className="vn-pin" aria-hidden="true" />
            <span className="vn-kind">{LABEL[p.kind]}{p.mine && <em>yours</em>}</span>
            <p>{p.text}</p>
            <div className="vn-foot">
              <small>{postedAgo(p.day, today)}</small>
              <button className={cx("vn-like", p.liked && "is-on")} aria-pressed={p.liked} aria-label={`${p.liked ? "Unlike" : "Like"} · ${p.likes}`} onClick={() => void like(p)}>
                <Icon name="heart" size={15} />{p.likes}
              </button>
              {p.mine
                ? <button className="vn-more" onClick={() => void remove(p)} title="Take down"><Icon name="trash" size={14} /></button>
                : <button className="vn-more" onClick={() => void report(p)} title="Report"><Icon name="flag" size={14} /></button>}
            </div>
          </li>
        ))}
      </ul>

      <p className="voice-fine">
        No names, no photos, no links. Only the words you write are sent to Claude to check them, never who you are. Three reports hide a post for everyone.
        If something is really wrong, talk to a teacher or Guidance, or reach Kids Help Phone any time: 1-800-668-6868 or text CONNECT to 686868.
      </p>
    </div>
  );
}
