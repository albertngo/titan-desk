"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { productDetailsAction } from "@/app/q/[id]/edit/actions";
import { dateLabel, deskProductUrl, hostOf, infoFlags, infoRows, infoTitle, type ProductDetails } from "@/lib/editor/productInfo";

/** Details already read this visit, by catalogue record id; null = not found. Shared by every (i) on the page. */
const known = new Map<string, ProductDetails | null>();
const asking = new Map<string, Promise<ProductDetails | null>>();

function read(recordId: string): Promise<ProductDetails | null> {
  if (known.has(recordId)) return Promise.resolve(known.get(recordId) ?? null);
  let p = asking.get(recordId);
  if (!p) {
    p = productDetailsAction(recordId)
      .then((d) => {
        known.set(recordId, d);
        return d;
      })
      .finally(() => asking.delete(recordId));
    asking.set(recordId, p);
  }
  return p;
}

/** Shown while the catalogue is read, or when it couldn't be. */
function Waiting({ d, failed }: { d: ProductDetails | null | undefined; failed: boolean }) {
  if (d === null) return <span className="info-line">This product isn&apos;t in the catalogue any more.</span>;
  return <span className="info-line">{failed ? "Couldn't read the catalogue. Try again." : "Reading the catalogue…"}</span>;
}

/**
 * A flooring's details behind an (i) on its Materials line and in the floorings the customer can choose (Albert,
 * 2026-12-19: "are we able to hover/click over an i in the materials flooring section, to see MORE details for the
 * floor?"; then "it could open a modal for it; then also link to the askbert page"). Hover for the short version, click
 * for a popup with everything and a link to the product's page on the desk (photos, prices, Ask Bert). Read from the
 * catalogue the first time, then kept. Staff only; floats over the page, so nothing moves.
 */
export function ProductInfo({ recordId, name }: { recordId: string; name: string }) {
  const tipId = useId();
  const [d, setD] = useState<ProductDetails | null | undefined>(() => (known.has(recordId) ? known.get(recordId) : undefined));
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const load = () => {
    if (d !== undefined) return;
    setFailed(false);
    read(recordId).then(setD).catch(() => setFailed(true));
  };
  const title = d ? infoTitle(d) : null;
  const flags = d ? infoFlags(d) : [];
  const rows = d ? infoRows(d) : [];
  return (
    <>
      <span className="pc-tip info prod-info" onMouseEnter={load} onFocus={load}>
        <button
          type="button"
          className="pc-i"
          aria-describedby={tipId}
          aria-label={`More about ${name}`}
          onClick={(e) => {
            e.stopPropagation();
            load();
            setOpen(true);
          }}
        >
          i
        </button>
        <span role="tooltip" id={tipId} className="pc-tipbox">
          {!d ? (
            <Waiting d={d} failed={failed} />
          ) : (
            <>
              {title!.line && <span className="info-line prod-sub">{title!.line}</span>}
              <span className="info-line">
                <b>{title!.name}</b>
              </span>
              {flags.length > 0 && <span className="info-line prod-sub">{flags.join(" · ")}</span>}
              {rows.slice(0, 5).map((r) => (
                <span key={r.label} className="info-line">
                  {r.label}: {r.value}
                </span>
              ))}
              <span className="info-line prod-sub">Click for all the details</span>
            </>
          )}
        </span>
      </span>
      {open && <ProductModal d={d} failed={failed} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

function ProductModal({ d, failed, name, onClose }: { d: ProductDetails | null | undefined; failed: boolean; name: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  const title = d ? infoTitle(d) : null;
  const flags = d ? infoFlags(d) : [];
  const rows = d ? infoRows(d) : [];
  const desk = d ? deskProductUrl(d.sku) : null;
  // On document.body, like Delete quote's popup: the editor's sticky header would otherwise clip a fixed popup.
  return createPortal(
    <div className="modal modal-top" role="dialog" aria-modal="true" aria-label={`About ${name}`} onClick={onClose}>
      <div className="modal-card prod-modal" onClick={(e) => e.stopPropagation()}>
        <div className="card-h">
          {title?.name ?? name}
          <button ref={closeRef} type="button" className="linkbtn right" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="card-b prod-modal-b">
          {!d ? (
            <p className="note">
              <Waiting d={d} failed={failed} />
            </p>
          ) : (
            <>
              <div className="prod-modal-top">
                {/* eslint-disable-next-line @next/next/no-img-element -- an Airtable attachment address, short-lived */}
                {d.swatch && <img className="prod-modal-pic" src={d.swatch} alt={`${title!.name} swatch`} />}
                <div>
                  {title!.line && <p className="faint">{title!.line}</p>}
                  <p className="prod-modal-name">{title!.name}</p>
                  <p className="faint">
                    {d.sku}
                    {!d.active ? `${d.sku ? " · " : ""}Not active in the catalogue` : ""}
                  </p>
                  {flags.length > 0 && (
                    <p className="prod-modal-flags">
                      {flags.map((x) => (
                        <span key={x} className="chip ok">{x}</span>
                      ))}
                    </p>
                  )}
                </div>
              </div>
              {rows.length > 0 ? (
                <dl className="prod-modal-rows">
                  {rows.map((r) => (
                    <div key={r.label}>
                      <dt>{r.label}</dt>
                      <dd>{r.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="note">The catalogue has no specs for this product yet.</p>
              )}
              {d.notes && (
                <div className="prod-modal-notes">
                  <b>Salesperson notes</b>
                  <p>{d.notes}</p>
                </div>
              )}
              {(desk || d.supplierPage || d.priceList) && (
                <p className="prod-modal-acts">
                  {desk && (
                    <a className="btn" href={desk} target="_blank" rel="noreferrer" title="Photos, prices and Ask Bert about it">
                      Open on the desk ↗
                    </a>
                  )}
                  {d.priceList && (
                    <a className="btn" href={d.priceList} target="_blank" rel="noreferrer">
                      Price list{dateLabel(d.priceDate) ? ` · effective ${dateLabel(d.priceDate)}` : ""} ↗
                    </a>
                  )}
                  {!d.priceList && dateLabel(d.priceDate) && <span className="faint">Price list effective {dateLabel(d.priceDate)}</span>}
                  {d.supplierPage && (
                    <a className="btn" href={d.supplierPage} target="_blank" rel="noreferrer">
                      {hostOf(d.supplierPage)} ↗
                    </a>
                  )}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
