"use client";

import { useEffect, useState } from "react";
import { jobPhotosAction } from "@/app/q/[id]/actions";
import { CONV_STATE, setConversationOpen, type ConvState } from "@/lib/phone/conversationEvents";
import type { CompanyCamResult } from "@/lib/quotes/companycam";
import { CompanyCamPhotos } from "./CompanyCamPhotos";
import { Rooms } from "./Rooms";

/**
 * Rooms and Photos as tabs on the screen's right edge, pulled out like Conversation (Albert, 2026-11-29: "Can we put the
 * Rooms, Photos be a side pullable tab like conversation is"; vault `05_decisions/2026-11-29-quote-rooms-photos-side-tabs`).
 * The tabs stack in `#edge-tabs`, under Conversation's (which `ConversationDrawer` moves in here when it finds it). One
 * panel is open at a time, Conversation's included. Rooms stays mounted while closed, so nothing typed is lost; Photos
 * are read from CompanyCam the first time the panel opens. On a phone the Job card keeps its links to the pages instead.
 */

type Side = "rooms" | "photos";
type RoomsProps = { quoteRecordId: string; quoteNumber: string | null; raw: string; savedLabel: string | null; count: number };
type PhotosProps = { quoteRecordId: string; linkUrl: string; pinRaw?: string };

export function JobDrawers({ rooms, photos }: { rooms: RoomsProps | null; photos: PhotosProps | null }) {
  const [open, setOpen] = useState<Side | null>(null);
  const [roomsSeen, setRoomsSeen] = useState(false);
  const [cam, setCam] = useState<CompanyCamResult | null>(null);
  const [camAsked, setCamAsked] = useState(false);

  const show = (side: Side | null) => {
    if (side) setConversationOpen(false);
    if (side === "rooms") setRoomsSeen(true);
    // Asked the first time, and again after a failed read.
    if (side === "photos" && photos && (!camAsked || (cam && !cam.ok && cam.reason === "error"))) {
      setCamAsked(true);
      setCam(null);
      jobPhotosAction(photos.quoteRecordId).then(setCam, () => setCam({ ok: false, reason: "error", message: "Lost the connection. Close Photos and open it again to try again." }));
    }
    setOpen(side);
  };
  const toggle = (side: Side) => show(open === side ? null : side);

  // Conversation opening closes these; the page makes room for the open panel (globals.css), and Escape closes it.
  useEffect(() => {
    const onConv = (e: Event) => {
      if ((e as CustomEvent<ConvState>).detail?.open) setOpen(null);
    };
    window.addEventListener(CONV_STATE, onConv);
    return () => window.removeEventListener(CONV_STATE, onConv);
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    if (!open) {
      delete root.dataset.sideOpen;
      return;
    }
    root.dataset.sideOpen = open;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector(".conv-light")) return;
      setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      delete root.dataset.sideOpen;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = (
    <button type="button" className="side-close" onClick={() => setOpen(null)} aria-label="Close">
      ×
    </button>
  );

  return (
    <>
      <div id="edge-tabs" className="edge-tabs">
        {rooms && (
          <button type="button" className={`conv-tab side-tab${open === "rooms" ? " on" : ""}`} onClick={() => toggle("rooms")} aria-expanded={open === "rooms"} aria-controls="side-rooms">
            <span>Rooms</span>
            {rooms.count > 0 && <span className="conv-tab-n">{rooms.count}</span>}
          </button>
        )}
        {photos && (
          <button type="button" className={`conv-tab side-tab${open === "photos" ? " on" : ""}`} onClick={() => toggle("photos")} aria-expanded={open === "photos"} aria-controls="side-photos">
            <span>Photos</span>
          </button>
        )}
      </div>
      {rooms && roomsSeen && (
        <aside id="side-rooms" className="side-panel" aria-label="Rooms" hidden={open !== "rooms"}>
          {close}
          <Rooms quoteRecordId={rooms.quoteRecordId} quoteNumber={rooms.quoteNumber} raw={rooms.raw} savedLabel={rooms.savedLabel} />
        </aside>
      )}
      {photos && open === "photos" && (
        <aside id="side-photos" className="side-panel" aria-label="Photos">
          {close}
          {cam ? (
            <CompanyCamPhotos result={cam} linkUrl={photos.linkUrl} pin={{ quoteRecordId: photos.quoteRecordId, raw: photos.pinRaw ?? "" }} />
          ) : (
            <section className="card">
              <div className="card-h">Photos</div>
              <p className="empty">Loading the job&apos;s photos from CompanyCam…</p>
            </section>
          )}
        </aside>
      )}
    </>
  );
}
