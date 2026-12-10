import { changeLabel, datesIn, label, LANG_INFO, type CrewPage, type LabelKey, type Lang, type Text } from "@/lib/crew/model";

/**
 * The crew page's look (2026-12-10). Each fixed label and each translated line is shown in the crew's language with
 * the English under it (Albert: "Show the translation with the original English under it, so nothing gets lost").
 * Special Instructions are laid open, never in a toggle (Albert, same day: "special instructions done need to be
 * toggle in crew link"). Pure rendering.
 */
const dirOf = (lang: Lang) => (LANG_INFO[lang].rtl ? "rtl" : undefined);

/** A fixed label in the crew's language, the English under it. */
function L({ lang, k, n }: { lang: Lang; k: LabelKey; n?: number }) {
  const l = label(lang, k, n);
  return (
    <>
      <span dir={dirOf(lang)}>{l.t}</span>
      {l.en && <span className="crew-en">{l.en}</span>}
    </>
  );
}

/** Free text: the translation with the English under it, or the English alone. */
function Tx({ lang, t }: { lang: Lang; t: Text }) {
  return (
    <>
      <span dir={t.t ? dirOf(lang) : undefined}>{t.t ?? t.en}</span>
      {t.t && <span className="crew-en">{t.en}</span>}
    </>
  );
}

function Row({ lang, k, children }: { lang: Lang; k: LabelKey; children: React.ReactNode }) {
  return (
    <div className="crew-row">
      <div className="crew-k">
        <L lang={lang} k={k} />
      </div>
      <div className="crew-v">{children}</div>
    </div>
  );
}

export function CrewView({ page }: { page: CrewPage }) {
  const { lang } = page;
  const rtl = LANG_INFO[lang].rtl ? "rtl" : undefined;
  const updated = new Intl.DateTimeFormat(LANG_INFO[lang].locale, { timeZone: "America/Toronto", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(page.updated));
  const ins = page.instructions;
  const enDates = lang === "en" ? null : datesIn("en", page.start, page.end);
  return (
    <main className="gal crew-page" lang={lang}>
      <header className="gal-head">
        <div className="cq-logo">Titan Flooring</div>
        <h1>
          <span dir={rtl}>{datesIn(lang, page.start, page.end)}</span>
          {page.city ? `: ${page.city}` : ""}
        </h1>
        {enDates && <p className="crew-en crew-en-head">{enDates}</p>}
        <p className="muted">
          <L lang={lang} k="intro" /> <span className="faint">{LANG_INFO[lang].rtl ? "" : "· "}{label(lang, "updated").t} {updated}</span>
        </p>
      </header>

      {page.changes.length > 0 && (
        <section className="crew-box crew-changed">
          <h2>
            <L lang={lang} k="whatChanged" />
          </h2>
          <ul>
            {page.changes.map((c) => (
              <li key={c}>
                <L lang={lang} k={changeLabel(c)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="crew-box">
        <Row lang={lang} k="dates">
          <span dir={rtl}>{datesIn(lang, page.start, page.end)}</span>
          {enDates && <span className="crew-en">{enDates}</span>}
        </Row>
        {page.customer && <Row lang={lang} k="customer">{page.customer}</Row>}
        <Row lang={lang} k="address">{page.address ?? <L lang={lang} k="tbc" />}</Row>
        {page.phone && (
          <Row lang={lang} k="phone">
            <a href={`tel:${page.phone.replace(/[^\d+]/g, "")}`}>{page.phone}</a>
          </Row>
        )}
        {page.work && (
          <Row lang={lang} k="work">
            <strong>
              <L lang={lang} k={page.work.kind} />
            </strong>
            {page.work.lines.length > 0 && (
              <ul className="crew-lines">
                {page.work.lines.map((w, n) => (
                  <li key={n}>
                    <span className="crew-tag">
                      <L lang={lang} k={w.label} />
                    </span>
                    <div>
                      <Tx lang={lang} t={w.text} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Row>
        )}
        <Row lang={lang} k="scopePhotos">
          {page.photosLink ? (
            <a href={page.photosLink} className="crew-link">
              <L lang={lang} k="openPhotos" />
            </a>
          ) : (
            <L lang={lang} k="linkComing" />
          )}
        </Row>
      </section>

      {ins && (
        <section className="crew-box crew-special">
          <h2>
            <L lang={lang} k="special" />
          </h2>
          {ins.quote.length > 0 && (
            <>
              <h3>
                <L lang={lang} k="quote" />
              </h3>
              <ul>
                {ins.quote.map((q, n) => (
                  <li key={n}>
                    <strong>
                      <Tx lang={lang} t={q.label} />
                    </strong>
                    <div>
                      <Tx lang={lang} t={q.text} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          {ins.readFirst > 0 && (
            <>
              <h3>
                <L lang={lang} k="photos" />
              </h3>
              <ul>
                <li>
                  {page.photosLink ? (
                    <a href={page.photosLink} className="crew-link">
                      <L lang={lang} k={ins.readFirst === 1 ? "readFirstOne" : "readFirst"} n={ins.readFirst} />
                    </a>
                  ) : (
                    <L lang={lang} k={ins.readFirst === 1 ? "readFirstOne" : "readFirst"} n={ins.readFirst} />
                  )}
                </li>
                {ins.photoNotes.map((p, n) => (
                  <li key={n}>
                    <Tx lang={lang} t={p} />
                  </li>
                ))}
              </ul>
            </>
          )}
          {ins.manual.length > 0 && (
            <>
              <h3>
                <L lang={lang} k="manual" />
              </h3>
              <ul>
                {ins.manual.map((m, n) => (
                  <li key={n}>
                    <Tx lang={lang} t={m} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <p className="crew-foot muted">
        <L lang={lang} k="questions" />
      </p>
    </main>
  );
}
