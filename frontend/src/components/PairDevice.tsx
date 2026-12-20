import { useEffect, useState } from "react";
import { api } from "../api";
import { Icon } from "./Icon";

export function DeviceCode() {
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!code) return;
    const timer = setTimeout(() => { setCode(""); setNote("Code expired."); }, 120_000);
    return () => clearTimeout(timer);
  }, [code]);

  return <details className="pair-code">
    <summary>Connect the Mac or iPhone app</summary>
    <p>This code gives full access to your PETHS Bulletin account. Only enter it in your own PETHS Bulletin app. Never send it to anyone.</p>
    {code ? <>
      <input aria-label="One-time code" readOnly value={code} onFocus={e => e.target.select()} />
      <button className="btn" onClick={async () => {
        try { await navigator.clipboard.writeText(code); setNote("Copied. Paste it in PETHS Bulletin within two minutes."); }
        catch { setNote("Select the code and copy it manually."); }
      }}>Copy code</button>
    </> : <button className="btn" onClick={async () => {
      try { setCode((await api.deviceCode()).code); setNote("Expires in two minutes."); }
      catch { setNote("Couldn’t get a code. Check your connection and try again."); }
    }}>Get one-time code</button>}
    <p role="status">{note}</p>
  </details>;
}

export function PairDevice() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return <section className="pair-device">
    <form onSubmit={async e => {
      e.preventDefault();
      setBusy(true);
      try { await api.pair(code.trim()); window.location.replace("/"); }
      catch { setError("Check your connection or get a fresh code. Codes last two minutes."); setBusy(false); }
    }}>
      <h1>Connect this device</h1>
      <p>1. Sign in with Google in your browser.</p>
      <a className="btn" href="/" target="_blank" rel="noopener">Open browser <Icon name="external" size={16}/></a>
      <p>2. Select your name or <strong>More → Account &amp; privacy</strong>. Choose <strong>Connect the Mac or iPhone app</strong> and get a code.</p>
      <label>3. Paste your code within two minutes.<input type="password" aria-label="One-time code" autoComplete="off" required value={code} placeholder="Paste your own code" onChange={e => setCode(e.target.value)}/></label>
      <button disabled={busy || !code.trim()} className="btn btn-primary">{busy ? "Connecting…" : "Connect this device"}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  </section>;
}
