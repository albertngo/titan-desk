"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type KeyboardEvent } from "react";
import { saveSettingAction } from "@/app/settings/actions";

type Item = { key: string; group: string; label: string; help: string; kind: "switch" | "number" | "emails" | "phone"; unit?: string; min?: number; max?: number; value: string; by: string | null; when: string | null };

type Tab = { id: string; label: string; what: string; why: string; where: string; elsewhere?: string };
type Section = { group: string; tab: string; blurb: string };

/**
 * The Settings page's form (2026-11-10): one row per setting, each saving on its own. Since 2026-12-12 (Albert: "more
 * easier to navigate with subtabs and a short description for what it controls, why, where") the sections sit on
 * subtabs, each opening with what it controls, why, and where it shows up. Every panel stays mounted (hidden when not
 * picked), so a typed value survives a tab switch; the picked tab goes in the address as `?tab=` for a direct link.
 */
export function SettingsForm({ items, tabs, sections, initialTab }: { items: Item[]; tabs: Tab[]; sections: Section[]; initialTab: string | null }) {
  // A group with no section (a setting added without one) still shows, on the last tab, rather than vanishing.
  const known = new Set(sections.map((s) => s.group));
  const extra = [...new Set(items.map((i) => i.group))].filter((g) => !known.has(g)).map((g) => ({ group: g, tab: tabs[tabs.length - 1].id, blurb: "" }));
  const all = [...sections, ...extra];
  const live = tabs.filter((t) => all.some((s) => s.tab === t.id && items.some((i) => i.group === s.group)));
  const [tab, setTab] = useState(live.some((t) => t.id === initialTab) ? (initialTab as string) : live[0]?.id);
  const pick = (id: string) => {
    setTab(id);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", id);
    window.history.replaceState(window.history.state, "", url);
  };
  const keys = (e: KeyboardEvent, i: number) => {
    const n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? live.length - 1 : null;
    if (n === null) return;
    e.preventDefault();
    const t = live[(n + live.length) % live.length];
    pick(t.id);
    document.getElementById(`st-tab-${t.id}`)?.focus();
  };
  return (
    <>
      <div className="tabs st-tabs" role="tablist" aria-label="Settings areas">
        {live.map((t, i) => (
          <button
            key={t.id}
            id={`st-tab-${t.id}`}
            type="button"
            role="tab"
            className="tab"
            aria-selected={t.id === tab}
            aria-controls={`st-panel-${t.id}`}
            tabIndex={t.id === tab ? 0 : -1}
            onClick={() => pick(t.id)}
            onKeyDown={(e) => keys(e, i)}
          >
            <span className="t-name">{t.label}</span>
            <span className="t-amt">{items.filter((it) => all.some((s) => s.tab === t.id && s.group === it.group)).length}</span>
          </button>
        ))}
      </div>
      {live.map((t) => (
        <section key={t.id} id={`st-panel-${t.id}`} role="tabpanel" aria-labelledby={`st-tab-${t.id}`} hidden={t.id !== tab} className="card st">
          <dl className="st-about">
            <div>
              <dt>Controls</dt>
              <dd>{t.what}</dd>
            </div>
            <div>
              <dt>Why</dt>
              <dd>{t.why}</dd>
            </div>
            <div>
              <dt>Where</dt>
              <dd>{t.where}</dd>
            </div>
            {t.elsewhere && (
              <div>
                <dt>Not here</dt>
                <dd>{t.elsewhere}</dd>
              </div>
            )}
          </dl>
          {all
            .filter((s) => s.tab === t.id && items.some((i) => i.group === s.group))
            .map((s) => (
              <div key={s.group} className="st-sec">
                <h2 className="st-h">{s.group}</h2>
                {s.blurb && <p className="st-blurb">{s.blurb}</p>}
                {items.filter((i) => i.group === s.group).map((i) => (
                  <SettingRow key={i.key} item={i} />
                ))}
              </div>
            ))}
        </section>
      ))}
    </>
  );
}

function SettingRow({ item }: { item: Item }) {
  const router = useRouter();
  const [value, setValue] = useState(item.value);
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = (v: string) =>
    start(async () => {
      setMsg(null);
      const r = await saveSettingAction(item.key, v);
      setMsg(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.message });
      if (r.ok) router.refresh();
    });
  const changed = value !== item.value;
  return (
    <div className="st-row">
      <div className="st-what">
        <label className="st-label" htmlFor={`st-${item.key}`}>
          {item.label}
        </label>
        <span className="st-help">{item.help}</span>
        {item.by && <span className="st-meta">Last changed by {item.by}{item.when ? `, ${new Date(item.when).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" })}` : ""}</span>}
      </div>
      <div className="st-input">
        {item.kind === "switch" ? (
          <label className="st-switch">
            <input id={`st-${item.key}`} type="checkbox" checked={value === "on"} disabled={busy} onChange={(e) => { const v = e.target.checked ? "on" : "off"; setValue(v); save(v); }} />
            {value === "on" ? "On" : "Off"}
          </label>
        ) : (
          <>
            <input
              id={`st-${item.key}`}
              className="in"
              inputMode={item.kind === "number" ? "numeric" : undefined}
              type={item.kind === "phone" ? "tel" : "text"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={item.kind === "phone" ? "+14165550100" : item.kind === "emails" ? "you@titanflooring.ca" : undefined}
            />
            {item.unit && <span className="st-unit">{item.unit}</span>}
            <button type="button" className="btn small primary" disabled={busy || !changed} onClick={() => save(value)}>
              {busy ? "Saving…" : "Save"}
            </button>
          </>
        )}
        {msg && <span className={`st-msg${msg.ok ? "" : " bad"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}
