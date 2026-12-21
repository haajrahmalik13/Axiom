import { Sticker } from "../components/Sticker";
import { useEffect, useState } from "react";
import { api, LOGIN_URL, VoiceBlocked, type VoiceAnswer, type VoiceAudience, type VoiceFeed, type VoiceKind, type VoicePost } from "../api";
import { Icon, type IconName } from "../components/Icon";
import { cx } from "../components/ui";
import { postedAgo } from "../lib/time";
import "../styles/voice.css";

const KINDS: { id: VoiceKind; label: string; plural: string; icon: IconName; placeholder: string }[] = [
  { id: "idea", label: "Idea", plural: "Ideas", icon: "heart", placeholder: "Could the library stay open until 4 on Fridays?" },
  { id: "fix", label: "Issue", plural: "Issues", icon: "flag", placeholder: "The water fountain by room 204 has been broken for two weeks." },
  { id: "question", label: "Question", plural: "Questions", icon: "search", placeholder: "When do course selections open for next year?" },
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.id, k])) as Record<VoiceKind, (typeof KINDS)[number]>;
const AUDIENCES: { id: VoiceAudience; label: string }[] = [
  { id: "everyone", label: "Whole school" },
  { id: "teachers", label: "Teachers" },
  { id: "office", label: "Office & admin" },
  { id: "guidance", label: "Guidance" },
  { id: "library", label: "Library" },
  { id: "clubs", label: "Clubs & events" },
];
const AUDIENCE = Object.fromEntries(AUDIENCES.map((a) => [a.id, a.label])) as Record<VoiceAudience, string>;
type Filter = "all" | VoiceKind;
type Blocked = { tip: string; support: boolean };

export function Voice({ today }: { today: string }) {
  const [feed, setFeed] = useState<VoiceFeed | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [kind, setKind] = useState<VoiceKind>("idea");
  const [audience, setAudience] = useState<VoiceAudience>("everyone");
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<"top" | "new">("top");
  const [fresh, setFresh] = useState<string | null>(null);

  function load() {
    return api.voiceFeed(today).then((f) => { setFeed(f); setError(""); }).catch((e: Error) => setError(e.message));
  }
  /** The server answers "Sign in with Google first." when there's no session, or it ran out. */
  const signedOut = needsSignIn(error) || needsSignIn(notice);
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
      const made = await api.voicePost(text.trim(), kind, today, audience);
      setText("");
      setFresh(made.id);
      setSort("new");
      setNotice("Posted. It’s on the board now.");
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
  async function vote(post: VoicePost) {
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

  const all = feed?.posts ?? [];
  const counts = { all: all.length, idea: 0, fix: 0, question: 0 } as Record<Filter, number>;
  for (const p of all) counts[p.kind] = (counts[p.kind] ?? 0) + 1;
  const posts = all
    .filter((p) => filter === "all" || p.kind === filter)
    .sort((a, b) => sort === "new" ? b.created_at.localeCompare(a.created_at) : b.likes - a.likes || b.created_at.localeCompare(a.created_at));

  return (
    <div className="view voice">
      <header className="voice-head">
        <h1 className="display"><Sticker page="voice" />Student Voice</h1>
        <p>Suggest a change, flag a problem or ask other students.</p>
      </header>

      {signedOut ? <SignInReminder /> : <>
      <form className="voice-compose" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <div className="vc-row">
          <span className="vc-label" id="vc-kind">What is it?</span>
          <div className="vc-seg" role="group" aria-labelledby="vc-kind">
            {KINDS.map((k) => (
              <button type="button" key={k.id} aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
                <Icon name={k.icon} size={15} />{k.label}
              </button>
            ))}
          </div>
        </div>
        <div className="vc-row">
          <span className="vc-label" id="vc-for">{kind === "question" ? "Who could answer?" : "Who is it for?"}</span>
          <div className="vc-chips" role="group" aria-labelledby="vc-for">
            {AUDIENCES.map((a) => (
              <button type="button" key={a.id} aria-pressed={audience === a.id} onClick={() => setAudience(a.id)}>{a.label}</button>
            ))}
          </div>
        </div>
        <textarea value={text} maxLength={max + 40} rows={3} disabled={busy || (!!feed && left === 0)}
          onChange={(e) => { setText(e.target.value); setBlocked(null); }}
          placeholder={KIND[kind].placeholder} aria-label="Your post" />
        {blocked && <BlockedTip blocked={blocked} />}
        <div className="vc-foot">
          <span className={cx("vc-count", length > max && "is-over")}>{length}/{max}</span>
          <span className="vc-left">{!feed ? "" : left === 0 ? `You’ve posted ${feed.per_day} times today. Come back tomorrow.` : `${left} of ${feed.per_day} posts left today`}</span>
          <button className="btn btn-primary" disabled={busy || length < 4 || length > max || left === 0}>
            {busy ? <><span className="study-spinner" aria-hidden="true" />Checking…</> : <>Post anonymously<Icon name="arrow" size={15} /></>}
          </button>
        </div>
        {notice && <p className="vc-notice" role="status">{notice}</p>}
      </form>

      {all.length > 0 && (
        <div className="voice-bar">
          <div className="voice-tabs" role="group" aria-label="Show posts">
            {(["all", ...KINDS.map((k) => k.id)] as Filter[]).map((f) => (
              <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : KIND[f].plural}{feed && <span>{counts[f] ?? 0}</span>}
              </button>
            ))}
          </div>
          {posts.length > 1 && <div className="voice-sort" role="group" aria-label="Sort">
            <button aria-pressed={sort === "top"} onClick={() => setSort("top")}>Most agreed</button>
            <button aria-pressed={sort === "new"} onClick={() => setSort("new")}>Newest</button>
          </div>}
        </div>
      )}

      {error && !signedOut && (
        <div className="voice-empty is-error" role="alert">
          <b>The board couldn’t load.</b>
          <span>{error === "Not Found" ? "The PETHS Bulletin server needs a restart to pick up the suggestion box." : error}</span>
          <button className="btn" onClick={() => void load()}>Try again</button>
        </div>
      )}
      {!feed && !error && <p className="voice-loading" role="status">Loading the board…</p>}
      {feed && !posts.length && (
        <div className="voice-empty">
          <b>{!all.length || filter === "all" ? "Nothing posted yet this week." : `No ${KIND[filter].plural.toLowerCase()} yet this week.`}</b>
          {all.length ? <button className="btn" onClick={() => setFilter("all")}>Show all posts</button> : <span>Posts stay up for a week.</span>}
        </div>
      )}

      <ul className="voice-list">
        {posts.map((p) => (
          <Post key={p.id} post={p} today={today} fresh={p.id === fresh}
            onVote={() => void vote(p)} onReport={() => void report(p)} onRemove={() => void remove(p)}
            onAnswers={(answers) => update(p, { answers })} />
        ))}
      </ul>
      </>}

      <p className="voice-fine">
        Posts are anonymous: nobody can see who wrote them. Everything is checked before it goes up, so keep it respectful and about things, not people.
        Three reports take a post down. If something is really wrong, talk to a teacher or Guidance, or reach Kids Help Phone any time: 1-800-668-6868 or text CONNECT to 686868.
      </p>
    </div>
  );
}

export function needsSignIn(message: string): boolean {
  return /sign in/i.test(message);
}

function SignInReminder() {
  return (
    <section className="voice-signin" aria-labelledby="voice-signin-title">
      <span className="voice-signin-icon" aria-hidden="true"><Icon name="shield" size={22} /></span>
      <div>
        <h2 id="voice-signin-title">Sign in to use the suggestion box</h2>
        <p>
          The board is only for Trudeau students, so sign in with your school Google account to read posts, agree with
          them, post your own and answer questions. Signing in never puts your name on anything: every post stays anonymous.
        </p>
      </div>
      <a className="btn btn-primary" href={LOGIN_URL}>Sign in with Google<Icon name="arrow" size={15} /></a>
    </section>
  );
}

function BlockedTip({ blocked }: { blocked: Blocked }) {
  return (
    <div className={cx("vc-blocked", blocked.support && "is-support")} role="alert">
      <Icon name={blocked.support ? "heart" : "pencil"} size={17} />
      <p>{blocked.tip}</p>
    </div>
  );
}

function Post({ post, today, fresh, onVote, onReport, onRemove, onAnswers }: {
  post: VoicePost; today: string; fresh: boolean;
  onVote: () => void; onReport: () => void; onRemove: () => void; onAnswers: (answers: VoiceAnswer[]) => void;
}) {
  const kind = KIND[post.kind] ?? KIND.idea;
  const question = post.kind === "question";
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [note, setNote] = useState("");

  async function answer() {
    const clean = text.trim();
    if (busy || clean.length < 4) return;
    setBusy(true); setBlocked(null); setNote("");
    try {
      const made = await api.voiceAnswer(post.id, clean, today);
      onAnswers([...post.answers, { id: made.id, text: clean.replace(/\s+/g, " "), day: today, mine: true }]);
      setText(""); setOpen(false);
    } catch (e) {
      if (e instanceof VoiceBlocked) setBlocked({ tip: e.tip, support: e.support });
      else setNote((e as Error).message);
    } finally { setBusy(false); }
  }
  async function reportAnswer(a: VoiceAnswer) {
    if (!window.confirm("Report this answer?")) return;
    try { await api.voiceAnswerReport(a.id); onAnswers(post.answers.filter((x) => x.id !== a.id)); } catch (e) { setNote((e as Error).message); }
  }
  async function removeAnswer(a: VoiceAnswer) {
    if (!window.confirm("Delete your answer?")) return;
    try { await api.voiceAnswerDelete(a.id); onAnswers(post.answers.filter((x) => x.id !== a.id)); } catch (e) { setNote((e as Error).message); }
  }

  return (
    <li className={cx("voice-post", `kind-${post.kind}`, fresh && "is-fresh")}>
      <button className={cx("vp-vote", post.liked && "is-on")} aria-pressed={post.liked} onClick={onVote}
        aria-label={`${question ? "I have this question too" : "I agree"} · ${post.likes}`} title={question ? "Same question" : "I agree"}>
        <Icon name="chevron" size={18} />
        <b>{post.likes}</b>
      </button>
      <div className="vp-body">
        <div className="vp-tags">
          <span className={`vp-kind kind-${post.kind}`}><Icon name={kind.icon} size={13} />{kind.label}</span>
          <span className="vp-for">{question ? "Asking" : "For"} {AUDIENCE[post.audience] ?? "Whole school"}</span>
          {post.mine && <span className="vp-mine">Yours</span>}
        </div>
        <p className="vp-text">{post.text}</p>
        <div className="vp-meta">
          <span>{postedAgo(post.day, today)}</span>
          {question && <button className="vp-link" onClick={() => setOpen(!open)}><Icon name="pencil" size={13} />Answer</button>}
          {post.mine
            ? <button className="vp-link" onClick={onRemove}><Icon name="trash" size={13} />Take down</button>
            : <button className="vp-link" onClick={onReport}><Icon name="flag" size={13} />Report</button>}
        </div>

        {question && post.answers.length > 0 && (
          <ol className="vp-answers" aria-label="Answers">
            {post.answers.map((a) => (
              <li key={a.id}>
                <p>{a.text}</p>
                <span>
                  {postedAgo(a.day, today)}{a.mine && " · yours"}
                  {a.mine
                    ? <button onClick={() => void removeAnswer(a)}>Delete</button>
                    : <button onClick={() => void reportAnswer(a)}>Report</button>}
                </span>
              </li>
            ))}
          </ol>
        )}
        {question && open && (
          <form className="vp-reply" onSubmit={(e) => { e.preventDefault(); void answer(); }}>
            <textarea value={text} rows={2} maxLength={320} autoFocus placeholder="Share what you know. Answers are anonymous too."
              onChange={(e) => { setText(e.target.value); setBlocked(null); }} aria-label="Your answer" />
            {blocked && <BlockedTip blocked={blocked} />}
            <div>
              <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy || text.trim().length < 4 || text.trim().length > 280}>
                {busy ? "Checking…" : "Post answer"}
              </button>
            </div>
          </form>
        )}
        {note && <p className="vc-notice" role="status">{note}</p>}
      </div>
    </li>
  );
}
