import type { JobChange } from "@/lib/projectWeek/changes";
import { firstName, type BoardJob } from "@/lib/projectWeek/model";
import { workKind, workLines } from "@/lib/projectWeek/work";

/**
 * The crew link (Albert, 2026-12-10; vault `05_decisions/2026-12-10-project-week-crew-link`, amended
 * `2026-12-10-crew-link-instructions-open` and `2026-12-10-crew-pages-app-and-airtable`). Pure.
 *
 * Under each job on an installer's own Project Week page sits "For your crew (no pay): <link>". The link opens one page
 * for that one job on the customer deployment (`/w/<signed link>`), which the installer forwards himself. It shows the
 * day, dates and city, the customer's first name, address and phone, the work, the scope photos link and the Special
 * Instructions laid open. It never carries the payment type, the payout, a payout card picture, Ready to be paid,
 * totals or a pay line in What changed: `CrewPage` has no field that could hold one.
 *
 * Language: Titan Team → Crew Language. Fixed labels are translated once, here in code. Only free text (work lines,
 * instructions, photo notes) goes to Claude, through src/lib/crew/translate.ts, cached per page. The customer's name,
 * the address and the phone are never translated. Every translated line keeps the English under it.
 */

export const LANGS = ["en", "zh", "es", "pt", "ru", "uk", "pl", "fa", "vi"] as const;
export type Lang = (typeof LANGS)[number];

/** Each language's name as Claude is asked for it, its date locale and its writing direction. */
export const LANG_INFO: Record<Lang, { name: string; locale: string; rtl?: true }> = {
  en: { name: "English", locale: "en-CA" },
  zh: { name: "Simplified Chinese", locale: "zh-CN" },
  es: { name: "Spanish", locale: "es" },
  pt: { name: "Portuguese (Brazil)", locale: "pt-BR" },
  ru: { name: "Russian", locale: "ru" },
  uk: { name: "Ukrainian", locale: "uk" },
  pl: { name: "Polish", locale: "pl" },
  fa: { name: "Persian (Farsi)", locale: "fa-IR-u-ca-gregory-nu-latn", rtl: true },
  vi: { name: "Vietnamese", locale: "vi" },
};

/** Titan Team → Crew Language as Notion names it ("Chinese 中文", "Spanish Español", ...). Empty or unknown is English. */
export function crewLang(select: string | null | undefined): Lang {
  const first = (select ?? "").trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  const byName: Record<string, Lang> = { english: "en", chinese: "zh", spanish: "es", portuguese: "pt", russian: "ru", ukrainian: "uk", polish: "pl", farsi: "fa", persian: "fa", vietnamese: "vi" };
  return byName[first] ?? "en";
}

const EN = {
  title: "Job details",
  intro: "For the crew on this one job.",
  updated: "Updated",
  dates: "Dates",
  to: "to",
  city: "City",
  customer: "Customer",
  address: "Address",
  phone: "Customer phone",
  work: "Work",
  scopePhotos: "Scope photos",
  openPhotos: "Open the job photos",
  linkComing: "Photo link coming",
  special: "Special instructions",
  quote: "Quote",
  photos: "Photos",
  manual: "From the office",
  readFirst: "{n} photos to read first, at the top of the job photos",
  readFirstOne: "1 photo to read first, at the top of the job photos",
  whatChanged: "What changed",
  new: "New job",
  datesChanged: "The dates changed",
  addressChanged: "The address changed",
  scopeChanged: "The work changed",
  instructionsChanged: "Special instructions updated",
  photosAdded: "Photos added",
  Install: "Install",
  Remove: "Remove",
  Prep: "Prep",
  Stairs: "Stairs",
  "Flooring Only": "Flooring Only",
  "Stairs Only": "Stairs Only",
  "Flooring & Stairs": "Flooring & Stairs",
  tbc: "To be confirmed",
  questions: "Questions about this job? Ask the installer who sent you this link.",
};
export type LabelKey = keyof typeof EN;

/** The fixed labels, translated once (2026-12-10: "fixed labels (Address, Work, ...) translated once and kept in code"). */
export const LABELS: Record<Lang, Record<LabelKey, string>> = {
  en: EN,
  zh: {
    title: "工作详情",
    intro: "本页面只供这项工作的施工人员使用。",
    updated: "更新于",
    dates: "日期",
    to: "至",
    city: "城市",
    customer: "客户",
    address: "地址",
    phone: "客户电话",
    work: "工作内容",
    scopePhotos: "工地照片",
    openPhotos: "打开工地照片",
    linkComing: "照片链接稍后提供",
    special: "特别说明",
    quote: "报价",
    photos: "照片",
    manual: "办公室备注",
    readFirst: "{n} 张照片需要先看，在工地照片的最上方",
    readFirstOne: "1 张照片需要先看，在工地照片的最上方",
    whatChanged: "有哪些变更",
    new: "新工作",
    datesChanged: "日期已更改",
    addressChanged: "地址已更改",
    scopeChanged: "工作内容已更改",
    instructionsChanged: "特别说明已更新",
    photosAdded: "已添加照片",
    Install: "安装",
    Remove: "拆除",
    Prep: "准备",
    Stairs: "楼梯",
    "Flooring Only": "仅地板",
    "Stairs Only": "仅楼梯",
    "Flooring & Stairs": "地板和楼梯",
    tbc: "待确认",
    questions: "对这项工作有疑问？请问把这个链接发给你的安装师傅。",
  },
  es: {
    title: "Detalles del trabajo",
    intro: "Para el equipo de este trabajo.",
    updated: "Actualizado",
    dates: "Fechas",
    to: "a",
    city: "Ciudad",
    customer: "Cliente",
    address: "Dirección",
    phone: "Teléfono del cliente",
    work: "Trabajo",
    scopePhotos: "Fotos del trabajo",
    openPhotos: "Abrir las fotos del trabajo",
    linkComing: "El enlace de fotos llegará pronto",
    special: "Instrucciones especiales",
    quote: "Presupuesto",
    photos: "Fotos",
    manual: "De la oficina",
    readFirst: "{n} fotos para ver primero, arriba en las fotos del trabajo",
    readFirstOne: "1 foto para ver primero, arriba en las fotos del trabajo",
    whatChanged: "Qué cambió",
    new: "Trabajo nuevo",
    datesChanged: "Cambiaron las fechas",
    addressChanged: "Cambió la dirección",
    scopeChanged: "Cambió el trabajo",
    instructionsChanged: "Instrucciones especiales actualizadas",
    photosAdded: "Fotos añadidas",
    Install: "Instalar",
    Remove: "Quitar",
    Prep: "Preparación",
    Stairs: "Escaleras",
    "Flooring Only": "Solo piso",
    "Stairs Only": "Solo escaleras",
    "Flooring & Stairs": "Piso y escaleras",
    tbc: "Por confirmar",
    questions: "¿Preguntas sobre este trabajo? Pregunte al instalador que le envió este enlace.",
  },
  pt: {
    title: "Detalhes do trabalho",
    intro: "Para a equipe deste trabalho.",
    updated: "Atualizado",
    dates: "Datas",
    to: "a",
    city: "Cidade",
    customer: "Cliente",
    address: "Endereço",
    phone: "Telefone do cliente",
    work: "Trabalho",
    scopePhotos: "Fotos da obra",
    openPhotos: "Abrir as fotos da obra",
    linkComing: "O link das fotos chega em breve",
    special: "Instruções especiais",
    quote: "Orçamento",
    photos: "Fotos",
    manual: "Do escritório",
    readFirst: "{n} fotos para ver primeiro, no topo das fotos da obra",
    readFirstOne: "1 foto para ver primeiro, no topo das fotos da obra",
    whatChanged: "O que mudou",
    new: "Trabalho novo",
    datesChanged: "As datas mudaram",
    addressChanged: "O endereço mudou",
    scopeChanged: "O trabalho mudou",
    instructionsChanged: "Instruções especiais atualizadas",
    photosAdded: "Fotos adicionadas",
    Install: "Instalar",
    Remove: "Remover",
    Prep: "Preparação",
    Stairs: "Escadas",
    "Flooring Only": "Só piso",
    "Stairs Only": "Só escadas",
    "Flooring & Stairs": "Piso e escadas",
    tbc: "A confirmar",
    questions: "Dúvidas sobre este trabalho? Pergunte ao instalador que enviou este link.",
  },
  ru: {
    title: "Сведения о работе",
    intro: "Для бригады на этом объекте.",
    updated: "Обновлено",
    dates: "Даты",
    to: "по",
    city: "Город",
    customer: "Клиент",
    address: "Адрес",
    phone: "Телефон клиента",
    work: "Работа",
    scopePhotos: "Фото объекта",
    openPhotos: "Открыть фото объекта",
    linkComing: "Ссылка на фото будет позже",
    special: "Особые указания",
    quote: "Смета",
    photos: "Фото",
    manual: "От офиса",
    readFirst: "Сначала посмотрите фото ({n}), они вверху фото объекта",
    readFirstOne: "Сначала посмотрите 1 фото, оно вверху фото объекта",
    whatChanged: "Что изменилось",
    new: "Новая работа",
    datesChanged: "Даты изменились",
    addressChanged: "Адрес изменился",
    scopeChanged: "Работа изменилась",
    instructionsChanged: "Особые указания обновлены",
    photosAdded: "Добавлены фото",
    Install: "Укладка",
    Remove: "Демонтаж",
    Prep: "Подготовка",
    Stairs: "Лестница",
    "Flooring Only": "Только пол",
    "Stairs Only": "Только лестница",
    "Flooring & Stairs": "Пол и лестница",
    tbc: "Уточняется",
    questions: "Вопросы по этой работе? Спросите установщика, который прислал вам эту ссылку.",
  },
  uk: {
    title: "Відомості про роботу",
    intro: "Для бригади на цьому об'єкті.",
    updated: "Оновлено",
    dates: "Дати",
    to: "по",
    city: "Місто",
    customer: "Клієнт",
    address: "Адреса",
    phone: "Телефон клієнта",
    work: "Робота",
    scopePhotos: "Фото об'єкта",
    openPhotos: "Відкрити фото об'єкта",
    linkComing: "Посилання на фото буде пізніше",
    special: "Особливі вказівки",
    quote: "Кошторис",
    photos: "Фото",
    manual: "Від офісу",
    readFirst: "Спершу перегляньте фото ({n}), вони вгорі фото об'єкта",
    readFirstOne: "Спершу перегляньте 1 фото, воно вгорі фото об'єкта",
    whatChanged: "Що змінилося",
    new: "Нова робота",
    datesChanged: "Дати змінилися",
    addressChanged: "Адреса змінилася",
    scopeChanged: "Робота змінилася",
    instructionsChanged: "Особливі вказівки оновлено",
    photosAdded: "Додано фото",
    Install: "Монтаж",
    Remove: "Демонтаж",
    Prep: "Підготовка",
    Stairs: "Сходи",
    "Flooring Only": "Лише підлога",
    "Stairs Only": "Лише сходи",
    "Flooring & Stairs": "Підлога і сходи",
    tbc: "Уточнюється",
    questions: "Питання щодо цієї роботи? Запитайте монтажника, який надіслав вам це посилання.",
  },
  pl: {
    title: "Szczegóły zlecenia",
    intro: "Dla ekipy na tym jednym zleceniu.",
    updated: "Zaktualizowano",
    dates: "Daty",
    to: "do",
    city: "Miasto",
    customer: "Klient",
    address: "Adres",
    phone: "Telefon klienta",
    work: "Praca",
    scopePhotos: "Zdjęcia z budowy",
    openPhotos: "Otwórz zdjęcia z budowy",
    linkComing: "Link do zdjęć wkrótce",
    special: "Instrukcje specjalne",
    quote: "Wycena",
    photos: "Zdjęcia",
    manual: "Od biura",
    readFirst: "Najpierw obejrzyj zdjęcia ({n}), są na górze zdjęć z budowy",
    readFirstOne: "Najpierw obejrzyj 1 zdjęcie, jest na górze zdjęć z budowy",
    whatChanged: "Co się zmieniło",
    new: "Nowe zlecenie",
    datesChanged: "Zmieniły się daty",
    addressChanged: "Zmienił się adres",
    scopeChanged: "Zmienił się zakres pracy",
    instructionsChanged: "Zaktualizowano instrukcje specjalne",
    photosAdded: "Dodano zdjęcia",
    Install: "Montaż",
    Remove: "Demontaż",
    Prep: "Przygotowanie",
    Stairs: "Schody",
    "Flooring Only": "Tylko podłoga",
    "Stairs Only": "Tylko schody",
    "Flooring & Stairs": "Podłoga i schody",
    tbc: "Do potwierdzenia",
    questions: "Pytania o to zlecenie? Zapytaj montażystę, który wysłał ci ten link.",
  },
  fa: {
    title: "جزئیات کار",
    intro: "فقط برای گروه کاری همین پروژه.",
    updated: "به‌روزرسانی",
    dates: "تاریخ‌ها",
    to: "تا",
    city: "شهر",
    customer: "مشتری",
    address: "نشانی",
    phone: "تلفن مشتری",
    work: "کار",
    scopePhotos: "عکس‌های کار",
    openPhotos: "باز کردن عکس‌های کار",
    linkComing: "لینک عکس‌ها به‌زودی",
    special: "دستورالعمل‌های ویژه",
    quote: "پیش‌فاکتور",
    photos: "عکس‌ها",
    manual: "از طرف دفتر",
    readFirst: "اول این عکس‌ها را ببینید ({n})، بالای عکس‌های کار",
    readFirstOne: "اول این عکس را ببینید، بالای عکس‌های کار",
    whatChanged: "چه چیزی تغییر کرد",
    new: "کار جدید",
    datesChanged: "تاریخ‌ها تغییر کرد",
    addressChanged: "نشانی تغییر کرد",
    scopeChanged: "کار تغییر کرد",
    instructionsChanged: "دستورالعمل‌های ویژه به‌روز شد",
    photosAdded: "عکس اضافه شد",
    Install: "نصب",
    Remove: "برداشتن",
    Prep: "آماده‌سازی",
    Stairs: "پله",
    "Flooring Only": "فقط کف",
    "Stairs Only": "فقط پله",
    "Flooring & Stairs": "کف و پله",
    tbc: "در انتظار تأیید",
    questions: "درباره این کار سؤال دارید؟ از نصابی که این لینک را فرستاده بپرسید.",
  },
  vi: {
    title: "Chi tiết công việc",
    intro: "Dành cho đội thợ của công việc này.",
    updated: "Cập nhật",
    dates: "Ngày",
    to: "đến",
    city: "Thành phố",
    customer: "Khách hàng",
    address: "Địa chỉ",
    phone: "Điện thoại khách hàng",
    work: "Công việc",
    scopePhotos: "Ảnh công trình",
    openPhotos: "Mở ảnh công trình",
    linkComing: "Sắp có link ảnh",
    special: "Hướng dẫn đặc biệt",
    quote: "Báo giá",
    photos: "Ảnh",
    manual: "Từ văn phòng",
    readFirst: "{n} ảnh cần xem trước, ở đầu ảnh công trình",
    readFirstOne: "1 ảnh cần xem trước, ở đầu ảnh công trình",
    whatChanged: "Thay đổi",
    new: "Công việc mới",
    datesChanged: "Đã đổi ngày",
    addressChanged: "Đã đổi địa chỉ",
    scopeChanged: "Đã đổi công việc",
    instructionsChanged: "Đã cập nhật hướng dẫn đặc biệt",
    photosAdded: "Đã thêm ảnh",
    Install: "Lắp đặt",
    Remove: "Tháo dỡ",
    Prep: "Chuẩn bị",
    Stairs: "Cầu thang",
    "Flooring Only": "Chỉ sàn",
    "Stairs Only": "Chỉ cầu thang",
    "Flooring & Stairs": "Sàn và cầu thang",
    tbc: "Chờ xác nhận",
    questions: "Có câu hỏi về công việc này? Hãy hỏi thợ lắp đặt đã gửi bạn link này.",
  },
};

/** A label in the page's language and in English (the English is shown under it when they differ). */
export function label(lang: Lang, k: LabelKey, n?: number): { t: string; en: string | null } {
  const fill = (s: string) => (n === undefined ? s : s.replace("{n}", String(n)));
  const en = fill(EN[k]);
  const t = fill(LABELS[lang][k]);
  return { t, en: t === en ? null : en };
}

/** Free text, in English and (once translated) in the page's language. */
export type Text = { en: string; t?: string };

const CHANGE_LABEL: Record<JobChange, LabelKey> = { new: "new", dates: "datesChanged", address: "addressChanged", scope: "scopeChanged", instructions: "instructionsChanged", photos: "photosAdded" };
export const changeLabel = (c: JobChange): LabelKey => CHANGE_LABEL[c];

/** What the crew page holds, stored as JSON on its Crew Pages row. Nothing about pay has a place here. */
export type CrewPage = {
  v: 1;
  lang: Lang;
  /** When the run built it, ISO. */
  updated: string;
  start: string | null;
  end: string | null;
  city: string | null;
  /** First name only, never translated. */
  customer: string | null;
  /** Street and city, never translated. */
  address: string | null;
  phone: string | null;
  work: { kind: LabelKey; lines: { label: LabelKey; text: Text }[] } | null;
  photosLink: string | null;
  instructions: { quote: { label: Text; text: Text }[]; readFirst: number; photoNotes: Text[]; manual: Text[] } | null;
  changes: JobChange[];
};

const WORK_LABELS = new Set<string>(["Install", "Remove", "Prep", "Stairs"]);
const KINDS = new Set<string>(["Flooring Only", "Stairs Only", "Flooring & Stairs"]);

/** One job's crew page in English, from the installer's own board job. No payout, payment type or card is read. */
export function crewPageOf(bj: Pick<BoardJob, "job" | "work" | "instructions" | "photoLink">, o: { lang: Lang; updated: string; changes?: JobChange[] }): CrewPage {
  const { job, work, instructions: ins } = bj;
  const kindOf = (k: string): LabelKey => (KINDS.has(k) ? (k as LabelKey) : "Flooring Only");
  const typeKind = (): LabelKey | null => {
    const t = (job.type ?? "").toLowerCase();
    return t === "both" ? "Flooring & Stairs" : t === "stairs" ? "Stairs Only" : t === "flooring" ? "Flooring Only" : null;
  };
  const kind = work ? kindOf(workKind(work, job.type)) : typeKind();
  return {
    v: 1,
    lang: o.lang,
    updated: o.updated,
    start: job.start,
    end: job.end,
    city: job.city,
    customer: firstName(job.customer) || null,
    address: [job.street, job.city].filter(Boolean).join(", ") || null,
    phone: job.phone,
    work: kind ? { kind, lines: work ? workLines(work).map((w) => ({ label: (WORK_LABELS.has(w.label) ? w.label : "Install") as LabelKey, text: { en: w.text } })) : [] } : null,
    photosLink: bj.photoLink ?? job.shareLink ?? null,
    instructions:
      ins && ins.count
        ? {
            quote: ins.quote.map((q) => ({ label: { en: q.label }, text: { en: q.text } })),
            readFirst: ins.photos.length,
            photoNotes: ins.photos.flatMap((p) => (p.description?.trim() ? [{ en: p.description.trim() }] : [])),
            manual: ins.manual.map((m) => ({ en: m })),
          }
        : null,
    changes: o.changes ?? [],
  };
}

/** Every Text on a page, so the translator can fill them in. */
function texts(p: CrewPage): Text[] {
  const out: Text[] = [];
  for (const l of p.work?.lines ?? []) out.push(l.text);
  if (p.instructions) {
    for (const q of p.instructions.quote) out.push(q.label, q.text);
    out.push(...p.instructions.photoNotes, ...p.instructions.manual);
  }
  return out;
}

/** The free text Claude would be asked to translate: only work lines, instructions and photo notes, each once. */
export const freeTexts = (p: CrewPage): string[] => (p.lang === "en" ? [] : [...new Set(texts(p).map((t) => t.en.trim()).filter(Boolean))]);

/** The page with each free text's translation filled in from `map` (English text to translation); a miss stays English. */
export function withTranslations(p: CrewPage, map: Record<string, string>): CrewPage {
  const copy = JSON.parse(JSON.stringify(p)) as CrewPage;
  if (copy.lang === "en") return copy;
  for (const t of texts(copy)) {
    const tr = map[t.en.trim()];
    if (typeof tr === "string" && tr.trim() && tr.trim() !== t.en.trim()) t.t = tr.trim();
  }
  return copy;
}

/** The translation cache on a Crew Pages row: one language, English text to translation. */
export type Cache = { lang: Lang; t: Record<string, string> };

export function parseCache(raw: unknown): Cache | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const c = JSON.parse(raw) as Cache;
    return c && LANGS.includes(c.lang) && c.t && typeof c.t === "object" ? c : null;
  } catch {
    return null;
  }
}

/** The cache kept on the row: only the texts this page still uses, so it never grows past the page. */
export const pruneCache = (lang: Lang, used: string[], map: Record<string, string>): Cache => ({ lang, t: Object.fromEntries(used.flatMap((u) => (typeof map[u] === "string" ? [[u, map[u]]] : []))) });

export function parseCrewPage(raw: unknown): CrewPage | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const p = JSON.parse(raw) as CrewPage;
    return p && p.v === 1 && LANGS.includes(p.lang) ? p : null;
  } catch {
    return null;
  }
}

/** The row's key: `<Titan Team id>:<Titan Projects id>`, 32 hex each. Null for anything else. */
export function crewKey(memberId: string, projectId: string): string | null {
  const m = memberId.replace(/-/g, "").toLowerCase();
  const p = projectId.replace(/-/g, "").toLowerCase();
  return /^[0-9a-f]{32}$/.test(m) && /^[0-9a-f]{32}$/.test(p) ? `${m}:${p}` : null;
}

/** "Mon Dec 14" in the page's language. */
export function dayIn(lang: Lang, iso: string): string {
  return new Intl.DateTimeFormat(LANG_INFO[lang].locale, { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(new Date(`${iso}T12:00:00Z`));
}

/** The job's dates in the page's language: one day, or "start to end". */
export function datesIn(lang: Lang, start: string | null, end: string | null): string {
  if (!start) return LABELS[lang].tbc;
  return end && end !== start ? `${dayIn(lang, start)} ${LABELS[lang].to} ${dayIn(lang, end)}` : dayIn(lang, start);
}
