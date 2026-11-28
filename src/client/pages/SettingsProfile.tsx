import { useEffect, useState } from "react";
import { feedbackConfigSchema, feedbackListSchema, feedbackRatingSchema, feedbackSchema } from "../../shared/schemas";
import { api } from "../lib/api";
import { useNotify } from "../lib/notify";
import { useSession } from "../lib/session";
import { useSettings } from "../lib/settings";

export function SettingsPage() {
  const { settings, saveSettings, updateSettings } = useSettings();
  const [dateFormat, setDateFormat] = useState(settings.dateFormat);
  const [timezone, setTimezone] = useState(settings.timezone);
  const [density, setDensity] = useState(settings.density);
  const [reduceMotion, setReduceMotion] = useState(settings.reduceMotion);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDateFormat(settings.dateFormat);
    setTimezone(settings.timezone);
    setDensity(settings.density);
    setReduceMotion(settings.reduceMotion);
  }, [settings]);

  function save() {
    saveSettings({ dateFormat, timezone, density, reduceMotion });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  }

  return (
    <div className="enterprise-card max-w-lg space-y-4 p-6">
      <h1 className="text-xl font-semibold text-slate-900">Settings</h1>
      <label className="block text-sm font-medium text-slate-700">Date format
        <select className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900" value={dateFormat} onChange={(e) => setDateFormat(e.target.value)}>
          <option>ISO</option>
          <option>US</option>
          <option>EU</option>
        </select>
      </label>
      <label className="block text-sm font-medium text-slate-700">Timezone
        <input className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
      </label>
      <label className="block text-sm font-medium text-slate-700">Density
        <select className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900" value={density} onChange={(e) => setDensity(e.target.value)}>
          <option value="comfortable">Comfortable</option>
          <option value="compact">Compact</option>
        </select>
      </label>
      <label className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800">
        <span>
          Reduce motion
          <span className="block text-xs text-slate-500">Minimizes transitions, floating loops, and number count-ups</span>
        </span>
        <input
          type="checkbox"
          checked={reduceMotion}
          onChange={(e) => {
            const next = e.target.checked;
            setReduceMotion(next);
            updateSettings({ reduceMotion: next });
          }}
        />
      </label>
      <div className="flex items-center gap-3">
        <button type="button" className="motion-btn-primary rounded-lg bg-[#2563eb] px-4 py-2 text-sm font-medium text-white hover:bg-[#1d4ed8]" onClick={save}>Save locally</button>
        {saved && <span className="text-xs font-medium text-[#16a34a]">Saved</span>}
      </div>
      <FeedbackWidget />
    </div>
  );
}

function FeedbackWidget() {
  const { push } = useNotify();
  const [rating, setRating] = useState(5);
  const [note, setNote] = useState("");
  const [cfg, setCfg] = useState<ReturnType<typeof feedbackConfigSchema.parse> | null>(null);

  useEffect(() => {
    void api("/api/feedback/config", feedbackConfigSchema, { onInvalid: push }).then(setCfg);
  }, [push]);

  if (!cfg?.enabled) return null;
  return (
    <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <h2 className="text-sm font-semibold text-slate-900">Feedback</h2>
      <input type="range" min={1} max={cfg.maxStars} value={rating} onChange={(e) => setRating(Number(e.target.value))} />
      <textarea className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900" value={note} onChange={(e) => setNote(e.target.value)} />
      <button
        type="button"
        className="mt-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
        onClick={() => void api("/api/feedback", feedbackSchema, { method: "POST", body: JSON.stringify({ rating, note }), onInvalid: push })}
      >
        Send
      </button>
    </div>
  );
}

export function ProfilePage() {
  const { user } = useSession();
  const { push } = useNotify();
  const [rating, setRating] = useState<ReturnType<typeof feedbackRatingSchema.parse> | null>(null);
  const [mine, setMine] = useState<ReturnType<typeof feedbackListSchema.parse> | null>(null);

  useEffect(() => {
    void api("/api/feedback/rating", feedbackRatingSchema, { onInvalid: push }).then(setRating);
    void api("/api/feedback/mine", feedbackListSchema, { onInvalid: push }).then(setMine);
  }, [push]);

  if (!user) return null;
  return (
    <div className="enterprise-card max-w-lg p-6">
      <h1 className="text-xl font-semibold text-slate-900">Profile</h1>
      <dl className="mt-4 grid grid-cols-2 gap-2.5 text-sm">
        <dt className="text-slate-400">Email</dt><dd className="text-slate-800">{user.email}</dd>
        <dt className="text-slate-400">Role</dt><dd className="text-slate-800">{user.role}</dd>
        <dt className="text-slate-400">Projects</dt><dd className="text-slate-800">{user.projectIds.join(", ")}</dd>
      </dl>
      {rating && <p className="mt-6 text-sm text-slate-500">Team rating {rating.average.toFixed(1)} / 5 ({rating.count})</p>}
      <ul className="mt-3 space-y-1 text-sm text-slate-600">
        {mine?.items.map((i) => <li key={i.id}>{i.rating}★ {i.note}</li>)}
      </ul>
    </div>
  );
}
