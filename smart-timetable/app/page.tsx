"use client"

import type React from "react"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ClipboardCheck,
  Layers,
  Lock,
  Plus,
  Radar,
  Trash2,
  Unlock,
  Users,
  X,
} from "lucide-react"

/* ============================================================================
   TYPES
   ========================================================================== */

type ResourceKind = "room" | "lab"
type CollisionType = "ROOM" | "BATCH" | "LAB" | "CAPACITY"
type DayId = "MON" | "TUE" | "WED" | "THU" | "FRI"
type Tab = "OVERVIEW" | "SCHEDULE" | "COLLISIONS" | "PUBLISHED"

interface Room {
  id: string
  name: string
  capacity: number
  kind: ResourceKind
}

interface Batch {
  id: string
  name: string
  count: number
}

interface Session {
  id: string
  course: string
  batchId: string
  faculty: string
  day: DayId
  start: string // "09:00"
  end: string // "10:00"
  roomId: string
}

interface Collision {
  id: string
  type: CollisionType
  day: DayId
  window: string // "10:00–11:00"
  resource: string
  sessionIds: string[]
  explanation: string
}

/* ============================================================================
   STATIC DEFINITIONS
   ========================================================================== */

const DAYS: { id: DayId; label: string }[] = [
  { id: "MON", label: "Monday" },
  { id: "TUE", label: "Tuesday" },
  { id: "WED", label: "Wednesday" },
  { id: "THU", label: "Thursday" },
  { id: "FRI", label: "Friday" },
]

const SLOTS = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00"]
const TIME_OPTIONS = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"]
const DAY_END = "16:00"

const ROOMS: Room[] = [
  { id: "r201", name: "R-201", capacity: 60, kind: "room" },
  { id: "r202", name: "R-202", capacity: 60, kind: "room" },
  { id: "r204", name: "R-204", capacity: 50, kind: "room" },
  { id: "r301", name: "R-301", capacity: 80, kind: "room" },
  { id: "r302", name: "R-302", capacity: 40, kind: "room" },
  { id: "lab1", name: "Programming Lab 1", capacity: 40, kind: "lab" },
  { id: "lab2", name: "Networking Lab", capacity: 40, kind: "lab" },
]

const BATCHES: Batch[] = [
  { id: "cse-a", name: "CSE-A", count: 62 },
  { id: "cse-b", name: "CSE-B", count: 55 },
  { id: "it-a", name: "IT-A", count: 48 },
]

const COURSES = ["DBMS", "Operating Systems", "Computer Networks", "Data Structures", "Mathematics"]
const FACULTY = ["Prof. Sharma", "Prof. Patel", "Prof. Mehta"]

const ROOM_MAP = new Map(ROOMS.map((r) => [r.id, r]))
const BATCH_MAP = new Map(BATCHES.map((b) => [b.id, b]))

/* ----------------------------------------------------------------------------
   SEED SESSIONS — intentionally seeded to produce a clean demonstration set:
   2 ROOM · 2 BATCH · 1 LAB · 1 CAPACITY  =  06 COLLISIONS
   -------------------------------------------------------------------------- */

const SEED_SESSIONS: Session[] = [
  // ROOM collision A — R-201 double booked Monday 10:00
  { id: "s1", course: "DBMS", batchId: "cse-b", faculty: "Prof. Sharma", day: "MON", start: "10:00", end: "11:00", roomId: "r201" },
  { id: "s2", course: "Mathematics", batchId: "it-a", faculty: "Prof. Mehta", day: "MON", start: "10:00", end: "11:00", roomId: "r201" },
  // ROOM collision B — R-202 double booked Tuesday 11:00
  { id: "s3", course: "Computer Networks", batchId: "cse-b", faculty: "Prof. Patel", day: "TUE", start: "11:00", end: "12:00", roomId: "r202" },
  { id: "s4", course: "Data Structures", batchId: "it-a", faculty: "Prof. Sharma", day: "TUE", start: "11:00", end: "12:00", roomId: "r202" },
  // BATCH collision A — CSE-B in two rooms at once Wednesday 09:00
  { id: "s5", course: "DBMS", batchId: "cse-b", faculty: "Prof. Sharma", day: "WED", start: "09:00", end: "10:00", roomId: "r201" },
  { id: "s6", course: "Operating Systems", batchId: "cse-b", faculty: "Prof. Patel", day: "WED", start: "09:00", end: "10:00", roomId: "r202" },
  // BATCH collision B — IT-A in two rooms at once Thursday 13:00
  { id: "s7", course: "Mathematics", batchId: "it-a", faculty: "Prof. Mehta", day: "THU", start: "13:00", end: "14:00", roomId: "r204" },
  { id: "s8", course: "Computer Networks", batchId: "it-a", faculty: "Prof. Patel", day: "THU", start: "13:00", end: "14:00", roomId: "r202" },
  // LAB collision — Programming Lab 1 double booked Friday 10:00
  { id: "s9", course: "Operating Systems", batchId: "cse-b", faculty: "Prof. Sharma", day: "FRI", start: "10:00", end: "11:00", roomId: "lab1" },
  { id: "s10", course: "Data Structures", batchId: "it-a", faculty: "Prof. Mehta", day: "FRI", start: "10:00", end: "11:00", roomId: "lab1" },
  // CAPACITY collision — CSE-B (62) placed in R-201 (60) Friday 14:00
  { id: "s11", course: "Mathematics", batchId: "cse-a", faculty: "Prof. Mehta", day: "FRI", start: "14:00", end: "15:00", roomId: "r201" },
  // Clean filler sessions (no collisions)
  { id: "s12", course: "Data Structures", batchId: "cse-a", faculty: "Prof. Sharma", day: "MON", start: "13:00", end: "14:00", roomId: "r301" },
  { id: "s13", course: "Computer Networks", batchId: "cse-a", faculty: "Prof. Patel", day: "TUE", start: "09:00", end: "10:00", roomId: "r301" },
  { id: "s14", course: "Operating Systems", batchId: "it-a", faculty: "Prof. Mehta", day: "WED", start: "14:00", end: "15:00", roomId: "r204" },
  { id: "s15", course: "DBMS", batchId: "cse-b", faculty: "Prof. Sharma", day: "THU", start: "09:00", end: "10:00", roomId: "r301" },
  { id: "s16", course: "Data Structures", batchId: "cse-b", faculty: "Prof. Patel", day: "FRI", start: "09:00", end: "10:00", roomId: "r202" },
]

/* ============================================================================
   VALIDATION ENGINE  (pure — no UI)
   ========================================================================== */

const timeToMin = (t: string) => {
  const [h, m] = t.split(":").map(Number)
  return h * 60 + m
}
const minToTime = (m: number) => {
  const h = Math.floor(m / 60)
  const mm = m % 60
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`
}
// Two intervals overlap when: existingStart < newEnd AND existingEnd > newStart
const overlaps = (aS: number, aE: number, bS: number, bE: number) => aS < bE && aE > bS

function detectCollisions(sessions: Session[]): Collision[] {
  const out: Collision[] = []

  const label = (s: Session) => {
    const b = BATCH_MAP.get(s.batchId)!
    return `${s.course} · ${b.name}`
  }

  for (let i = 0; i < sessions.length; i++) {
    for (let j = i + 1; j < sessions.length; j++) {
      const a = sessions[i]
      const b = sessions[j]
      if (a.day !== b.day) continue
      const aS = timeToMin(a.start)
      const aE = timeToMin(a.end)
      const bS = timeToMin(b.start)
      const bE = timeToMin(b.end)
      if (!overlaps(aS, aE, bS, bE)) continue

      const winStart = minToTime(Math.max(aS, bS))
      const winEnd = minToTime(Math.min(aE, bE))
      const window = `${winStart}–${winEnd}`

      // Room / Lab double booking
      if (a.roomId === b.roomId) {
        const room = ROOM_MAP.get(a.roomId)!
        if (room.kind === "lab") {
          out.push({
            id: `lab-${a.id}-${b.id}`,
            type: "LAB",
            day: a.day,
            window,
            resource: room.name,
            sessionIds: [a.id, b.id],
            explanation: `${room.name} is double-booked. ${label(a)} and ${label(b)} require the same lab during ${window}.`,
          })
        } else {
          out.push({
            id: `room-${a.id}-${b.id}`,
            type: "ROOM",
            day: a.day,
            window,
            resource: room.name,
            sessionIds: [a.id, b.id],
            explanation: `${room.name} is double-booked. ${label(a)} and ${label(b)} occupy the same room during ${window}.`,
          })
        }
      }

      // Batch clash
      if (a.batchId === b.batchId) {
        const batch = BATCH_MAP.get(a.batchId)!
        out.push({
          id: `batch-${a.id}-${b.id}`,
          type: "BATCH",
          day: a.day,
          window,
          resource: batch.name,
          sessionIds: [a.id, b.id],
          explanation: `${batch.name} is booked in two places at once — ${a.course} and ${b.course} both run during ${window}.`,
        })
      }
    }
  }

  // Capacity — evaluated per session for room-kind resources (labs run in split groups)
  for (const s of sessions) {
    const room = ROOM_MAP.get(s.roomId)!
    const batch = BATCH_MAP.get(s.batchId)!
    if (room.kind === "room" && batch.count > room.capacity) {
      out.push({
        id: `cap-${s.id}`,
        type: "CAPACITY",
        day: s.day,
        window: `${s.start}–${s.end}`,
        resource: room.name,
        sessionIds: [s.id],
        explanation: `${batch.name} has ${batch.count} students but ${room.name} seats only ${room.capacity}. Over capacity by ${batch.count - room.capacity}.`,
      })
    }
  }

  return out
}

// Rooms available to take a session (free + fitting), filtered by kind.
function suggestRooms(session: Session, sessions: Session[], kind: ResourceKind) {
  const batch = BATCH_MAP.get(session.batchId)!
  const sS = timeToMin(session.start)
  const sE = timeToMin(session.end)
  return ROOMS.filter((r) => {
    if (r.kind !== kind) return false
    if (r.id === session.roomId) return false
    if (kind === "room" && batch.count > r.capacity) return false
    const busy = sessions.some(
      (o) =>
        o.id !== session.id &&
        o.roomId === r.id &&
        o.day === session.day &&
        overlaps(sS, sE, timeToMin(o.start), timeToMin(o.end)),
    )
    return !busy
  })
}

// Free time slots (same day) to reschedule a batch clash.
function suggestSlots(session: Session, sessions: Session[]) {
  const dur = timeToMin(session.end) - timeToMin(session.start)
  const out: { start: string; end: string }[] = []
  for (const slot of SLOTS) {
    const st = timeToMin(slot)
    const en = st + dur
    if (en > timeToMin(DAY_END)) continue
    const batchBusy = sessions.some(
      (o) =>
        o.id !== session.id &&
        o.day === session.day &&
        o.batchId === session.batchId &&
        overlaps(st, en, timeToMin(o.start), timeToMin(o.end)),
    )
    const roomBusy = sessions.some(
      (o) =>
        o.id !== session.id &&
        o.day === session.day &&
        o.roomId === session.roomId &&
        overlaps(st, en, timeToMin(o.start), timeToMin(o.end)),
    )
    if (!batchBusy && !roomBusy) out.push({ start: slot, end: minToTime(en) })
  }
  return out
}

/* ============================================================================
   SMALL PRESENTATIONAL HELPERS
   ========================================================================== */

const COLLISION_META: Record<CollisionType, { tint: string; chip: string; icon: React.ReactNode }> = {
  ROOM: { tint: "text-destructive", chip: "border-destructive/40 text-destructive", icon: <Layers className="h-3.5 w-3.5" /> },
  BATCH: { tint: "text-destructive", chip: "border-destructive/40 text-destructive", icon: <Users className="h-3.5 w-3.5" /> },
  LAB: { tint: "text-destructive", chip: "border-destructive/40 text-destructive", icon: <Radar className="h-3.5 w-3.5" /> },
  CAPACITY: { tint: "text-destructive", chip: "border-destructive/40 text-destructive", icon: <AlertTriangle className="h-3.5 w-3.5" /> },
}

const pad2 = (n: number) => String(n).padStart(2, "0")

/* ============================================================================
   MAIN COMPONENT
   ========================================================================== */

export default function Page() {
  const [sessions, setSessions] = useState<Session[]>(SEED_SESSIONS)
  const [tab, setTab] = useState<Tab>("OVERVIEW")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Session | null>(null) // "new session" editor
  const [published, setPublished] = useState(false)
  const [publishedSnapshot, setPublishedSnapshot] = useState<Session[] | null>(null)
  const [hydrated, setHydrated] = useState(false)

  // --- persistence -----------------------------------------------------------
  useEffect(() => {
    try {
      const raw = localStorage.getItem("smarttimetable.v1")
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed.sessions)) setSessions(parsed.sessions)
        if (typeof parsed.published === "boolean") setPublished(parsed.published)
        if (Array.isArray(parsed.publishedSnapshot)) setPublishedSnapshot(parsed.publishedSnapshot)
      }
    } catch {
      /* ignore */
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    localStorage.setItem(
      "smarttimetable.v1",
      JSON.stringify({ sessions, published, publishedSnapshot }),
    )
  }, [sessions, published, publishedSnapshot, hydrated])

  // --- derived validation ----------------------------------------------------
  const collisions = useMemo(() => detectCollisions(sessions), [sessions])
  const counts = useMemo(() => {
    const c = { ROOM: 0, BATCH: 0, LAB: 0, CAPACITY: 0 }
    collisions.forEach((x) => (c[x.type] += 1))
    return c
  }, [collisions])
  const collidingSessionIds = useMemo(() => {
    const s = new Set<string>()
    collisions.forEach((c) => c.sessionIds.forEach((id) => s.add(id)))
    return s
  }, [collisions])
  const total = collisions.length
  const clear = total === 0

  // Re-lock publication if a clean-but-published schedule regains collisions
  useEffect(() => {
    if (published && !clear) setPublished(false)
  }, [published, clear])

  const selected = sessions.find((s) => s.id === selectedId) ?? null

  /* --- mutation helpers ---------------------------------------------------- */
  const updateSession = useCallback((id: string, patch: Partial<Session>) => {
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }, [])
  const deleteSession = useCallback((id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id))
    setSelectedId((cur) => (cur === id ? null : cur))
  }, [])
  const addSession = useCallback((s: Session) => {
    setSessions((prev) => [...prev, s])
  }, [])

  const startNewSession = () => {
    setSelectedId(null)
    setDraft({
      id: `s${Date.now()}`,
      course: COURSES[0],
      batchId: BATCHES[0].id,
      faculty: FACULTY[0],
      day: "MON",
      start: "09:00",
      end: "10:00",
      roomId: ROOMS[0].id,
    })
    setTab("SCHEDULE")
  }

  const publish = () => {
    if (!clear) return
    setPublished(true)
    setPublishedSnapshot(sessions)
    setTab("PUBLISHED")
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      <TopNav
        tab={tab}
        setTab={setTab}
        total={total}
        clear={clear}
        published={published}
      />

      <main className="mx-auto max-w-[1400px] px-4 pb-24 pt-6 md:px-8">
        <AnimatePresence mode="wait">
          {tab === "OVERVIEW" && (
            <motion.div key="ov" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <OverviewTab
                counts={counts}
                total={total}
                clear={clear}
                published={published}
                collisions={collisions}
                onPublish={publish}
                onGoto={setTab}
              />
            </motion.div>
          )}

          {tab === "SCHEDULE" && (
            <motion.div key="sc" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <ScheduleTab
                sessions={sessions}
                collisions={collisions}
                collidingSessionIds={collidingSessionIds}
                selectedId={selectedId}
                setSelectedId={(id) => {
                  setSelectedId(id)
                  setDraft(null)
                }}
                selected={selected}
                draft={draft}
                setDraft={setDraft}
                onNew={startNewSession}
                onUpdate={updateSession}
                onDelete={deleteSession}
                onAdd={(s) => {
                  addSession(s)
                  setDraft(null)
                  setSelectedId(s.id)
                }}
              />
            </motion.div>
          )}

          {tab === "COLLISIONS" && (
            <motion.div key="co" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <CollisionDesk
                collisions={collisions}
                sessions={sessions}
                onTransfer={(sessionId, roomId) => updateSession(sessionId, { roomId })}
                onReschedule={(sessionId, start, end) => updateSession(sessionId, { start, end })}
                onInspect={(id) => {
                  setSelectedId(id)
                  setDraft(null)
                  setTab("SCHEDULE")
                }}
              />
            </motion.div>
          )}

          {tab === "PUBLISHED" && (
            <motion.div key="pu" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
              <PublishedTab
                published={published}
                snapshot={publishedSnapshot}
                clear={clear}
                total={total}
                onGoto={setTab}
                onPublish={publish}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  )
}

/* ============================================================================
   TOP NAVIGATION
   ========================================================================== */

function TopNav({
  tab,
  setTab,
  total,
  clear,
  published,
}: {
  tab: Tab
  setTab: (t: Tab) => void
  total: number
  clear: boolean
  published: boolean
}) {
  const items: Tab[] = ["OVERVIEW", "SCHEDULE", "COLLISIONS", "PUBLISHED"]
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between md:px-8">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="grid h-7 w-7 place-items-center border border-foreground">
              <div className="h-3 w-3 border border-foreground" />
            </div>
            <span className="font-mono text-sm font-semibold tracking-[0.18em]">SMARTTIMETABLE</span>
          </div>
          <nav className="flex items-center gap-1">
            {items.map((it) => {
              const active = tab === it
              return (
                <button
                  key={it}
                  onClick={() => setTab(it)}
                  className={`relative px-3 py-1.5 font-mono text-[11px] tracking-[0.14em] transition-colors ${
                    active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {it}
                  {it === "COLLISIONS" && total > 0 && (
                    <span className="ml-1.5 inline-flex items-center border border-destructive/50 px-1 text-[10px] text-destructive">
                      {pad2(total)}
                    </span>
                  )}
                  {active && (
                    <motion.span
                      layoutId="navline"
                      className="absolute inset-x-1 -bottom-[13px] h-[2px] bg-accent"
                    />
                  )}
                </button>
              )
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <StatusBadge total={total} clear={clear} published={published} />
        </div>
      </div>
    </header>
  )
}

function StatusBadge({ total, clear, published }: { total: number; clear: boolean; published: boolean }) {
  if (published) {
    return (
      <div className="flex items-center gap-2 border border-accent bg-accent/10 px-3 py-1.5 font-mono text-[11px] tracking-[0.12em] text-accent">
        <Check className="h-3.5 w-3.5" /> PUBLISHED
      </div>
    )
  }
  if (clear) {
    return (
      <div className="flex items-center gap-2 border border-accent px-3 py-1.5 font-mono text-[11px] tracking-[0.12em] text-accent">
        <Unlock className="h-3.5 w-3.5" /> PUBLICATION AUTHORIZED
      </div>
    )
  }
  return (
    <div className="flex items-center gap-2 border border-destructive/50 bg-destructive/5 px-3 py-1.5 font-mono text-[11px] tracking-[0.12em] text-destructive">
      <Lock className="h-3.5 w-3.5" /> PUBLICATION LOCKED · {pad2(total)}
    </div>
  )
}

/* ============================================================================
   OVERVIEW TAB
   ========================================================================== */

function OverviewTab({
  counts,
  total,
  clear,
  published,
  collisions,
  onPublish,
  onGoto,
}: {
  counts: Record<CollisionType, number>
  total: number
  clear: boolean
  published: boolean
  collisions: Collision[]
  onPublish: () => void
  onGoto: (t: Tab) => void
}) {
  type Phase = "idle" | "scanning" | "done"
  const [phase, setPhase] = useState<Phase>("idle")
  const [step, setStep] = useState(0)
  const steps = ["ROOMS", "BATCHES", "LABS", "CAPACITY"]

  const runValidation = () => {
    setPhase("scanning")
    setStep(0)
    let i = 0
    const tick = () => {
      i += 1
      if (i <= steps.length) {
        setStep(i)
        setTimeout(tick, 420)
      } else {
        setPhase("done")
      }
    }
    setTimeout(tick, 420)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      {/* Status block */}
      <section className="border border-border bg-card">
        <SectionHeader label="VALIDATION OVERVIEW" note="pre-publication status" />
        <div className="grid gap-px bg-border sm:grid-cols-[auto_1fr]">
          <div className="flex flex-col justify-center bg-card p-6">
            <AnimatePresence mode="popLayout">
              <motion.div
                key={total}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="flex items-baseline gap-3"
              >
                <span className={`font-mono text-6xl font-semibold tabular-nums ${clear ? "text-accent" : "text-destructive"}`}>
                  {pad2(total)}
                </span>
                <span className="font-mono text-xs tracking-[0.2em] text-muted-foreground">
                  {clear ? "CLEAR" : "COLLISIONS"}
                </span>
              </motion.div>
            </AnimatePresence>
            <p className="mt-2 max-w-[24ch] text-sm leading-relaxed text-muted-foreground">
              {clear
                ? "No blocking collisions detected. The schedule is ready for publication."
                : "Blocking collisions must be resolved on the Collision Desk before publishing."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
            {(["ROOM", "BATCH", "LAB", "CAPACITY"] as CollisionType[]).map((t) => (
              <div key={t} className="bg-card p-4">
                <div className="font-mono text-3xl font-semibold tabular-nums">{pad2(counts[t])}</div>
                <div className="mt-1 flex items-center gap-1 font-mono text-[10px] tracking-[0.16em] text-muted-foreground">
                  {COLLISION_META[t].icon}
                  {t}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Validation runner */}
      <section className="border border-border bg-card">
        <SectionHeader label="SCHEDULE VALIDATION" note="run integrity checks" />
        <div className="p-6">
          <div className="space-y-px border border-border bg-border">
            {steps.map((s, idx) => {
              const running = phase === "scanning" && step === idx
              const checked = (phase === "scanning" && step > idx) || phase === "done"
              return (
                <div key={s} className="flex items-center justify-between bg-card px-4 py-2.5">
                  <span className="font-mono text-xs tracking-[0.14em]">{s}</span>
                  <span className="font-mono text-[11px] tracking-[0.14em]">
                    {running && (
                      <motion.span
                        animate={{ opacity: [0.3, 1, 0.3] }}
                        transition={{ repeat: Number.POSITIVE_INFINITY, duration: 0.9 }}
                        className="text-accent"
                      >
                        CHECKING
                      </motion.span>
                    )}
                    {checked && <span className="inline-flex items-center gap-1 text-accent"><Check className="h-3 w-3" /> OK</span>}
                    {!running && !checked && <span className="text-muted-foreground">—</span>}
                  </span>
                </div>
              )
            })}
          </div>

          <div className="mt-4 flex items-center gap-3">
            <button
              onClick={runValidation}
              disabled={phase === "scanning"}
              className="inline-flex items-center gap-2 border border-foreground bg-foreground px-4 py-2 font-mono text-[11px] tracking-[0.14em] text-background transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <ClipboardCheck className="h-3.5 w-3.5" /> VALIDATE SCHEDULE
            </button>

            <AnimatePresence>
              {phase === "done" && (
                <motion.span
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className={`font-mono text-[11px] tracking-[0.14em] ${clear ? "text-accent" : "text-destructive"}`}
                >
                  {clear ? "SCHEDULE CLEARED" : `${pad2(total)} COLLISIONS REMAIN`}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Publication gate */}
      <section className="border border-border bg-card lg:col-span-2">
        <SectionHeader label="PUBLICATION CONTROL" note="release the timetable" />
        <div className="flex flex-col items-start justify-between gap-4 p-6 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <div
              className={`grid h-12 w-12 place-items-center border ${
                clear ? "border-accent text-accent" : "border-destructive/50 text-destructive"
              }`}
            >
              {clear ? <Unlock className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <div>
              <div className={`font-mono text-sm tracking-[0.14em] ${clear ? "text-accent" : "text-destructive"}`}>
                {clear ? "PUBLICATION AUTHORIZED" : "PUBLICATION LOCKED"}
              </div>
              <div className="mt-0.5 text-sm text-muted-foreground">
                {clear
                  ? published
                    ? "Timetable has been published to all batches."
                    : "All checks passed. You may publish the timetable."
                  : `Resolve ${total} collision${total === 1 ? "" : "s"} to unlock publishing.`}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!clear && (
              <button
                onClick={() => onGoto("COLLISIONS")}
                className="inline-flex items-center gap-2 border border-border px-4 py-2 font-mono text-[11px] tracking-[0.14em] hover:bg-secondary"
              >
                OPEN COLLISION DESK <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              onClick={onPublish}
              disabled={!clear}
              className={`inline-flex items-center gap-2 px-5 py-2 font-mono text-[11px] tracking-[0.14em] transition ${
                clear
                  ? "border border-accent bg-accent text-accent-foreground hover:opacity-90"
                  : "cursor-not-allowed border border-border text-muted-foreground"
              }`}
            >
              {clear ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {published ? "PUBLISHED" : "PUBLISH"}
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

/* ============================================================================
   SCHEDULE TAB  (grid + connectors + inspector)
   ========================================================================== */

function ScheduleTab({
  sessions,
  collisions,
  collidingSessionIds,
  selectedId,
  setSelectedId,
  selected,
  draft,
  setDraft,
  onNew,
  onUpdate,
  onDelete,
  onAdd,
}: {
  sessions: Session[]
  collisions: Collision[]
  collidingSessionIds: Set<string>
  selectedId: string | null
  setSelectedId: (id: string | null) => void
  selected: Session | null
  draft: Session | null
  setDraft: (d: Session | null) => void
  onNew: () => void
  onUpdate: (id: string, patch: Partial<Session>) => void
  onDelete: (id: string) => void
  onAdd: (s: Session) => void
}) {
  const gridRef = useRef<HTMLDivElement>(null)
  const slipRefs = useRef<Map<string, HTMLElement>>(new Map())
  const [connectors, setConnectors] = useState<
    { id: string; x1: number; y1: number; x2: number; y2: number }[]
  >([])

  const pairCollisions = useMemo(() => collisions.filter((c) => c.sessionIds.length === 2), [collisions])

  const measure = useCallback(() => {
    const grid = gridRef.current
    if (!grid) return
    const gb = grid.getBoundingClientRect()
    const next: typeof connectors = []
    for (const c of pairCollisions) {
      const a = slipRefs.current.get(c.sessionIds[0])
      const b = slipRefs.current.get(c.sessionIds[1])
      if (!a || !b) continue
      const ra = a.getBoundingClientRect()
      const rb = b.getBoundingClientRect()
      next.push({
        id: c.id,
        x1: ra.left + ra.width / 2 - gb.left,
        y1: ra.top + ra.height / 2 - gb.top,
        x2: rb.left + rb.width / 2 - gb.left,
        y2: rb.top + rb.height / 2 - gb.top,
      })
    }
    setConnectors(next)
  }, [pairCollisions])

  useLayoutEffect(() => {
    measure()
    const t = setTimeout(measure, 250)
    return () => clearTimeout(t)
  }, [measure, sessions])

  useEffect(() => {
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [measure])

  const panelOpen = !!selected || !!draft

  return (
    <div className={`grid gap-6 ${panelOpen ? "xl:grid-cols-[1fr_340px]" : "grid-cols-1"}`}>
      <section className="border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs tracking-[0.16em]">WEEKLY BOARD</span>
            <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground">MON–FRI · 09:00–16:00</span>
          </div>
          <button
            onClick={onNew}
            className="inline-flex items-center gap-1.5 border border-foreground px-3 py-1.5 font-mono text-[11px] tracking-[0.12em] hover:bg-foreground hover:text-background"
          >
            <Plus className="h-3.5 w-3.5" /> NEW SESSION
          </button>
        </div>

        <div className="overflow-x-auto p-3">
          <div ref={gridRef} className="relative min-w-[860px]">
            {/* grid */}
            <div
              className="grid gap-px bg-border"
              style={{ gridTemplateColumns: `64px repeat(${DAYS.length}, 1fr)` }}
            >
              {/* header row */}
              <div className="bg-card" />
              {DAYS.map((d) => (
                <div
                  key={d.id}
                  className="bg-card px-2 py-2 text-center font-mono text-[11px] tracking-[0.16em] text-muted-foreground"
                >
                  {d.id}
                </div>
              ))}

              {/* time rows */}
              {SLOTS.map((slot) => (
                <RowFragment
                  key={slot}
                  slot={slot}
                  sessions={sessions}
                  collidingSessionIds={collidingSessionIds}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  slipRefs={slipRefs}
                />
              ))}
            </div>

            {/* collision connectors overlay */}
            <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
              {connectors.map((c) => (
                <g key={c.id}>
                  <motion.line
                    x1={c.x1}
                    y1={c.y1}
                    x2={c.x2}
                    y2={c.y2}
                    stroke="var(--destructive)"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    initial={{ pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 0.9 }}
                    transition={{ duration: 0.5 }}
                  />
                  {[
                    [c.x1, c.y1],
                    [c.x2, c.y2],
                  ].map(([x, y], i) => (
                    <motion.g
                      key={i}
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.35 }}
                      style={{ transformOrigin: `${x}px ${y}px` }}
                    >
                      <line x1={x - 4} y1={y - 4} x2={x + 4} y2={y + 4} stroke="var(--destructive)" strokeWidth={1.5} />
                      <line x1={x - 4} y1={y + 4} x2={x + 4} y2={y - 4} stroke="var(--destructive)" strokeWidth={1.5} />
                    </motion.g>
                  ))}
                </g>
              ))}
            </svg>
          </div>
        </div>
      </section>

      {/* Right inspector */}
      <AnimatePresence>
        {panelOpen && (
          <motion.aside
            key="inspector"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="h-max border border-border bg-card xl:sticky xl:top-24"
          >
            <SessionInspector
              key={draft ? "draft" : selected?.id}
              mode={draft ? "new" : "edit"}
              value={draft ?? selected!}
              collisions={collisions.filter((c) => (draft ? false : c.sessionIds.includes(selected!.id)))}
              onChange={(patch) => {
                if (draft) setDraft({ ...draft, ...patch })
                else if (selected) onUpdate(selected.id, patch)
              }}
              onClose={() => {
                setSelectedId(null)
                setDraft(null)
              }}
              onDelete={() => selected && onDelete(selected.id)}
              onCreate={() => draft && onAdd(draft)}
            />
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  )
}

function RowFragment({
  slot,
  sessions,
  collidingSessionIds,
  selectedId,
  onSelect,
  slipRefs,
}: {
  slot: string
  sessions: Session[]
  collidingSessionIds: Set<string>
  selectedId: string | null
  onSelect: (id: string) => void
  slipRefs: React.MutableRefObject<Map<string, HTMLElement>>
}) {
  return (
    <>
      <div className="flex items-start justify-end bg-card px-2 py-2">
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{slot}</span>
      </div>
      {DAYS.map((d) => {
        const cell = sessions.filter((s) => s.day === d.id && s.start === slot)
        return (
          <div key={d.id} className="min-h-[68px] bg-card p-1.5">
            <div className="flex flex-col gap-1.5">
              {cell.map((s) => (
                <SessionSlip
                  key={s.id}
                  session={s}
                  colliding={collidingSessionIds.has(s.id)}
                  selected={selectedId === s.id}
                  onSelect={() => onSelect(s.id)}
                  refCb={(el) => {
                    if (el) slipRefs.current.set(s.id, el)
                    else slipRefs.current.delete(s.id)
                  }}
                />
              ))}
            </div>
          </div>
        )
      })}
    </>
  )
}

function SessionSlip({
  session,
  colliding,
  selected,
  onSelect,
  refCb,
}: {
  session: Session
  colliding: boolean
  selected: boolean
  onSelect: () => void
  refCb: (el: HTMLElement | null) => void
}) {
  const room = ROOM_MAP.get(session.roomId)!
  const batch = BATCH_MAP.get(session.batchId)!
  return (
    <motion.button
      ref={refCb as React.Ref<HTMLButtonElement>}
      layout
      onClick={onSelect}
      initial={{ opacity: 0, y: 6 }}
      animate={
        colliding
          ? { opacity: 1, y: 0, x: [0, -2.5, 2.5, -2.5, 2.5, 0] }
          : { opacity: 1, y: 0, x: 0 }
      }
      transition={colliding ? { x: { duration: 0.4 }, default: { duration: 0.25 } } : { duration: 0.25 }}
      className={`group w-full border text-left transition-colors ${
        colliding
          ? "border-destructive/60 bg-destructive/5"
          : selected
            ? "border-accent bg-accent/5"
            : "border-border bg-background hover:border-foreground/40"
      }`}
    >
      <div className={`flex items-center justify-between border-b px-2 py-1 ${colliding ? "border-destructive/30" : "border-border"}`}>
        <span className="truncate font-mono text-[11px] font-semibold tracking-tight">{session.course}</span>
        <span className="ml-1 shrink-0 font-mono text-[10px] tabular-nums text-muted-foreground">
          {session.start}–{session.end}
        </span>
      </div>
      <div className="flex items-center justify-between px-2 py-1">
        <span className="font-mono text-[10px] tracking-[0.08em] text-muted-foreground">{batch.name}</span>
        <span className={`font-mono text-[10px] tabular-nums ${room.kind === "lab" ? "text-accent" : "text-foreground"}`}>
          {room.name}
        </span>
      </div>
      <div className="truncate px-2 pb-1 font-mono text-[10px] text-muted-foreground">{session.faculty}</div>
    </motion.button>
  )
}

/* ============================================================================
   SESSION INSPECTOR (right panel — new / edit)
   ========================================================================== */

function SessionInspector({
  mode,
  value,
  collisions,
  onChange,
  onClose,
  onDelete,
  onCreate,
}: {
  mode: "new" | "edit"
  value: Session
  collisions: Collision[]
  onChange: (patch: Partial<Session>) => void
  onClose: () => void
  onDelete: () => void
  onCreate: () => void
}) {
  const endOptions = TIME_OPTIONS.filter((t) => timeToMin(t) > timeToMin(value.start))
  return (
    <div>
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <span className="font-mono text-xs tracking-[0.16em]">{mode === "new" ? "NEW SESSION" : "INSPECTOR"}</span>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3 p-4">
        <Field label="COURSE">
          <Select value={value.course} onChange={(v) => onChange({ course: v })} options={COURSES} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="BATCH">
            <Select
              value={value.batchId}
              onChange={(v) => onChange({ batchId: v })}
              options={BATCHES.map((b) => ({ value: b.id, label: `${b.name} · ${b.count}` }))}
            />
          </Field>
          <Field label="FACULTY">
            <Select value={value.faculty} onChange={(v) => onChange({ faculty: v })} options={FACULTY} />
          </Field>
        </div>
        <Field label="DAY">
          <Select
            value={value.day}
            onChange={(v) => onChange({ day: v as DayId })}
            options={DAYS.map((d) => ({ value: d.id, label: d.label }))}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="START">
            <Select
              value={value.start}
              onChange={(v) => {
                const patch: Partial<Session> = { start: v }
                if (timeToMin(value.end) <= timeToMin(v)) {
                  const nextEnd = TIME_OPTIONS.find((t) => timeToMin(t) > timeToMin(v))
                  if (nextEnd) patch.end = nextEnd
                }
                onChange(patch)
              }}
              options={SLOTS}
            />
          </Field>
          <Field label="END">
            <Select value={value.end} onChange={(v) => onChange({ end: v })} options={endOptions} />
          </Field>
        </div>
        <Field label="ROOM / LAB">
          <Select
            value={value.roomId}
            onChange={(v) => onChange({ roomId: v })}
            options={ROOMS.map((r) => ({
              value: r.id,
              label: `${r.name} · ${r.capacity}${r.kind === "lab" ? " · LAB" : ""}`,
            }))}
          />
        </Field>

        {/* live collision notes */}
        {mode === "edit" && collisions.length > 0 && (
          <div className="border border-destructive/40 bg-destructive/5 p-3">
            <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] text-destructive">
              <AlertTriangle className="h-3 w-3" /> {pad2(collisions.length)} COLLISION{collisions.length === 1 ? "" : "S"}
            </div>
            <ul className="space-y-1">
              {collisions.map((c) => (
                <li key={c.id} className="text-[11px] leading-snug text-muted-foreground">
                  <span className="font-mono text-destructive">{c.type}</span> — {c.explanation}
                </li>
              ))}
            </ul>
          </div>
        )}

        {mode === "edit" && collisions.length === 0 && (
          <div className="flex items-center gap-1.5 border border-accent/50 bg-accent/5 px-3 py-2 font-mono text-[10px] tracking-[0.14em] text-accent">
            <Check className="h-3 w-3" /> NO COLLISIONS ON THIS SESSION
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          {mode === "new" ? (
            <button
              onClick={onCreate}
              className="inline-flex flex-1 items-center justify-center gap-1.5 border border-foreground bg-foreground px-3 py-2 font-mono text-[11px] tracking-[0.14em] text-background hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" /> ADD TO BOARD
            </button>
          ) : (
            <button
              onClick={onDelete}
              className="inline-flex items-center justify-center gap-1.5 border border-destructive/50 px-3 py-2 font-mono text-[11px] tracking-[0.14em] text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-3.5 w-3.5" /> DELETE
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
   COLLISION DESK
   ========================================================================== */

function CollisionDesk({
  collisions,
  sessions,
  onTransfer,
  onReschedule,
  onInspect,
}: {
  collisions: Collision[]
  sessions: Session[]
  onTransfer: (sessionId: string, roomId: string) => void
  onReschedule: (sessionId: string, start: string, end: string) => void
  onInspect: (id: string) => void
}) {
  return (
    <section className="border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <span className="font-mono text-xs tracking-[0.16em]">COLLISION DESK</span>
        <span className={`font-mono text-[11px] tracking-[0.14em] ${collisions.length ? "text-destructive" : "text-accent"}`}>
          {collisions.length ? `${pad2(collisions.length)} OPEN` : "ALL CLEAR"}
        </span>
      </div>

      {collisions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-20">
          <div className="grid h-12 w-12 place-items-center border border-accent text-accent">
            <Check className="h-6 w-6" />
          </div>
          <p className="font-mono text-xs tracking-[0.14em] text-accent">SCHEDULE CLEARED</p>
          <p className="text-sm text-muted-foreground">No collisions remain. Publication is authorized.</p>
        </div>
      ) : (
        <div className="grid gap-px bg-border">
          <AnimatePresence initial={false}>
            {collisions.map((c) => (
              <motion.div
                key={c.id}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-card"
              >
                <CollisionCard
                  collision={c}
                  sessions={sessions}
                  onTransfer={onTransfer}
                  onReschedule={onReschedule}
                  onInspect={onInspect}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  )
}

function CollisionCard({
  collision,
  sessions,
  onTransfer,
  onReschedule,
  onInspect,
}: {
  collision: Collision
  sessions: Session[]
  onTransfer: (sessionId: string, roomId: string) => void
  onReschedule: (sessionId: string, start: string, end: string) => void
  onInspect: (id: string) => void
}) {
  const affected = collision.sessionIds.map((id) => sessions.find((s) => s.id === id)!).filter(Boolean)
  const meta = COLLISION_META[collision.type]

  // For ROOM / LAB / CAPACITY we move the last-affected session to a free room.
  const targetSession = affected[affected.length - 1]
  const dayLabel = DAYS.find((d) => d.id === collision.day)?.label ?? collision.day

  const roomSuggestions =
    collision.type === "ROOM"
      ? suggestRooms(targetSession, sessions, "room")
      : collision.type === "LAB"
        ? suggestRooms(targetSession, sessions, "lab")
        : collision.type === "CAPACITY"
          ? suggestRooms(targetSession, sessions, "room")
          : []

  const slotSuggestions = collision.type === "BATCH" ? suggestSlots(targetSession, sessions) : []

  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[1fr_320px]">
      {/* left — diagnosis */}
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[10px] tracking-[0.14em] ${meta.chip}`}>
            {meta.icon}
            {collision.type}
          </span>
          <span className="font-mono text-[11px] tracking-[0.12em] text-muted-foreground">
            {dayLabel.toUpperCase()} · {collision.window}
          </span>
          <span className="font-mono text-[11px] tracking-[0.12em]">
            RESOURCE <span className="text-accent">{collision.resource}</span>
          </span>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-foreground">{collision.explanation}</p>

        <div className="mt-3 grid gap-1.5">
          <span className="font-mono text-[10px] tracking-[0.16em] text-muted-foreground">AFFECTED SESSIONS</span>
          {affected.map((s) => {
            const room = ROOM_MAP.get(s.roomId)!
            const batch = BATCH_MAP.get(s.batchId)!
            return (
              <button
                key={s.id}
                onClick={() => onInspect(s.id)}
                className="flex items-center justify-between border border-border px-2.5 py-1.5 text-left hover:border-foreground/40"
              >
                <span className="font-mono text-[11px]">
                  {s.course} <span className="text-muted-foreground">· {batch.name}</span>
                </span>
                <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                  {s.start}–{s.end} · {room.name}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* right — resolution */}
      <div className="border border-border bg-background p-3">
        <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] tracking-[0.16em] text-muted-foreground">
          <Radar className="h-3 w-3" /> RESOLUTION
        </div>

        {(collision.type === "ROOM" || collision.type === "LAB" || collision.type === "CAPACITY") && (
          <div className="space-y-1.5">
            <p className="text-[11px] leading-snug text-muted-foreground">
              Move <span className="font-mono text-foreground">{targetSession.course}</span> ({BATCH_MAP.get(targetSession.batchId)!.name}) to an available {collision.type === "LAB" ? "lab" : "room"}:
            </p>
            {roomSuggestions.length === 0 && (
              <p className="font-mono text-[11px] text-destructive">NO ALTERNATIVE AVAILABLE</p>
            )}
            {roomSuggestions.map((r) => (
              <div key={r.id} className="flex items-center justify-between border border-border px-2 py-1.5">
                <span className="font-mono text-[11px]">
                  {r.name} <span className="text-accent">— AVAILABLE</span>{" "}
                  <span className="tabular-nums text-muted-foreground">— {r.capacity} seats</span>
                </span>
                <button
                  onClick={() => onTransfer(targetSession.id, r.id)}
                  className="inline-flex items-center gap-1 border border-foreground px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] hover:bg-foreground hover:text-background"
                >
                  TRANSFER <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {collision.type === "BATCH" && (
          <div className="space-y-1.5">
            <p className="text-[11px] leading-snug text-muted-foreground">
              Reschedule <span className="font-mono text-foreground">{targetSession.course}</span> ({BATCH_MAP.get(targetSession.batchId)!.name}) to a free slot on {dayLabel}:
            </p>
            {slotSuggestions.length === 0 && (
              <p className="font-mono text-[11px] text-destructive">NO FREE SLOT — MOVE A SESSION MANUALLY</p>
            )}
            {slotSuggestions.map((slot) => (
              <div key={slot.start} className="flex items-center justify-between border border-border px-2 py-1.5">
                <span className="font-mono text-[11px] tabular-nums">
                  {slot.start}–{slot.end} <span className="text-accent">— FREE</span>
                </span>
                <button
                  onClick={() => onReschedule(targetSession.id, slot.start, slot.end)}
                  className="inline-flex items-center gap-1 border border-foreground px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] hover:bg-foreground hover:text-background"
                >
                  RESCHEDULE <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/* ============================================================================
   PUBLISHED TAB
   ========================================================================== */

function PublishedTab({
  published,
  snapshot,
  clear,
  total,
  onGoto,
  onPublish,
}: {
  published: boolean
  snapshot: Session[] | null
  clear: boolean
  total: number
  onGoto: (t: Tab) => void
  onPublish: () => void
}) {
  if (!published || !snapshot) {
    return (
      <section className="grid place-items-center border border-border bg-card py-24">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="grid h-14 w-14 place-items-center border border-border text-muted-foreground">
            <Lock className="h-6 w-6" />
          </div>
          <p className="font-mono text-sm tracking-[0.14em]">NOT YET PUBLISHED</p>
          <p className="max-w-[40ch] text-sm text-muted-foreground">
            {clear
              ? "The schedule is cleared. Publish it to release the final timetable to all batches."
              : `Resolve ${total} collision${total === 1 ? "" : "s"} on the Collision Desk before the timetable can be published.`}
          </p>
          {clear ? (
            <button
              onClick={onPublish}
              className="mt-1 inline-flex items-center gap-2 border border-accent bg-accent px-5 py-2 font-mono text-[11px] tracking-[0.14em] text-accent-foreground hover:opacity-90"
            >
              <Unlock className="h-3.5 w-3.5" /> PUBLISH NOW
            </button>
          ) : (
            <button
              onClick={() => onGoto("COLLISIONS")}
              className="mt-1 inline-flex items-center gap-2 border border-border px-5 py-2 font-mono text-[11px] tracking-[0.14em] hover:bg-secondary"
            >
              OPEN COLLISION DESK <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </section>
    )
  }

  return (
    <section className="relative border border-border bg-card">
      {/* CLEARED stamp */}
      <motion.div
        initial={{ opacity: 0, scale: 1.4, rotate: -12 }}
        animate={{ opacity: 1, scale: 1, rotate: -12 }}
        transition={{ type: "spring", stiffness: 200, damping: 14 }}
        className="pointer-events-none absolute right-6 top-4 z-10 select-none border-2 border-accent px-3 py-1"
      >
        <span className="font-mono text-sm font-bold tracking-[0.2em] text-accent">CLEARED · PUBLISHED</span>
      </motion.div>

      <div className="border-b border-border px-4 py-2.5">
        <span className="font-mono text-xs tracking-[0.16em]">PUBLISHED TIMETABLE</span>
      </div>

      <div className="overflow-x-auto p-3">
        <div
          className="grid min-w-[860px] gap-px bg-border"
          style={{ gridTemplateColumns: `64px repeat(${DAYS.length}, 1fr)` }}
        >
          <div className="bg-card" />
          {DAYS.map((d) => (
            <div key={d.id} className="bg-card px-2 py-2 text-center font-mono text-[11px] tracking-[0.16em] text-muted-foreground">
              {d.id}
            </div>
          ))}
          {SLOTS.map((slot) => (
            <PublishedRow key={slot} slot={slot} sessions={snapshot} />
          ))}
        </div>
      </div>
    </section>
  )
}

function PublishedRow({ slot, sessions }: { slot: string; sessions: Session[] }) {
  return (
    <>
      <div className="flex items-start justify-end bg-card px-2 py-2">
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{slot}</span>
      </div>
      {DAYS.map((d) => {
        const cell = sessions.filter((s) => s.day === d.id && s.start === slot)
        return (
          <div key={d.id} className="min-h-[64px] bg-card p-1.5">
            <div className="flex flex-col gap-1.5">
              {cell.map((s) => {
                const room = ROOM_MAP.get(s.roomId)!
                const batch = BATCH_MAP.get(s.batchId)!
                return (
                  <div key={s.id} className="border border-border bg-background">
                    <div className="flex items-center justify-between border-b border-border px-2 py-1">
                      <span className="truncate font-mono text-[11px] font-semibold">{s.course}</span>
                      <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                        {s.start}–{s.end}
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-2 py-1">
                      <span className="font-mono text-[10px] text-muted-foreground">{batch.name}</span>
                      <span className={`font-mono text-[10px] ${room.kind === "lab" ? "text-accent" : ""}`}>{room.name}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </>
  )
}

/* ============================================================================
   PRIMITIVES
   ========================================================================== */

function SectionHeader({ label, note }: { label: string; note?: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
      <span className="font-mono text-xs tracking-[0.16em]">{label}</span>
      {note && <span className="font-mono text-[10px] tracking-[0.12em] text-muted-foreground">{note}</span>}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-mono text-[10px] tracking-[0.16em] text-muted-foreground">{label}</span>
      {children}
    </label>
  )
}

type Opt = string | { value: string; label: string }

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: Opt[] }) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full appearance-none border border-border bg-background px-2.5 py-2 pr-8 font-mono text-[12px] text-foreground outline-none focus:border-accent"
      >
        {options.map((o) => {
          const val = typeof o === "string" ? o : o.value
          const lab = typeof o === "string" ? o : o.label
          return (
            <option key={val} value={val}>
              {lab}
            </option>
          )
        })}
      </select>
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">▾</span>
    </div>
  )
}
