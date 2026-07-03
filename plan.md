# Meeting Room UI — Implementation Plan

## Context
The current interview experience is a step-by-step wizard (show question → play audio → record → confirm transcript → next). It feels like a form. The goal is to redesign the candidate-facing interview page to feel like a real video call / meeting — with an AI interviewer presence, a running conversation, and auto-start recording so the candidate just talks naturally after the question is asked.

No backend changes are required. This is purely a frontend redesign of the interview flow.

---

## Layout — full-screen meeting room

Replace the current wizard with a full-screen, immersive dark-themed "meeting room":

```
┌─────────────────────────────────────────────────────┐
│  Interview Screen            Q 2 of 4    ● 03:42    │  ← top bar
├──────────────────────────┬──────────────────────────┤
│                          │                          │
│   ┌──────────────────┐   │   CONVERSATION           │
│   │   🤖             │   │                          │
│   │  AI Interviewer  │   │  ╭─────────────────╮    │
│   │  ● ● ● speaking  │   │  │ Tell me about   │    │  ← AI bubble
│   └──────────────────┘   │  │ yourself...     │    │
│                          │  ╰─────────────────╯    │
│  "Tell me about          │                          │
│   yourself..."           │  ╭─────────────────╮    │
│   (caption)              │  │ I have 2 years  │    │  ← candidate bubble
│                          │  │ of Python exp.. │    │
│                          │  ╰─────────────────╯    │
├──────────────────────────┴──────────────────────────┤
│  [🎙 Listening…]    or    [● Recording]             │  ← bottom bar
└─────────────────────────────────────────────────────┘
```

- **Left panel** — AI interviewer tile: avatar, name, animated speaking indicator (bouncing dots) while TTS plays, current question text as caption below
- **Right panel** — Scrollable conversation log: AI questions as left-aligned dark bubbles, candidate transcripts as right-aligned indigo bubbles, auto-scrolls as interview progresses
- **Bottom bar** — Full-width: mic state label, elapsed timer, question progress (Q x of y)

---

## Auto-start Recording Flow

After TTS finishes playing:
1. Show "Listening in 3…2…1…" countdown in the bottom bar
2. MediaRecorder starts automatically — candidate just talks
3. Candidate clicks **Stop** when done (no time limit)
4. Audio uploads → transcript returned → appears as candidate bubble in chat
5. 2.5 seconds later → auto-advances to next question
6. **Re-record** link visible during those 2.5s — cancels the timer and restarts recording for the same question

---

## Files to Create / Modify

### New: `frontend/components/interview/MeetingRoom.tsx`
Single component owning the entire interview flow. Props: `session: SessionDetail`, `onComplete: () => void`.

State:
- `currentIndex` — which question we're on
- `phase`: `"speaking"` | `"countdown"` | `"recording"` | `"transcribing"` | `"confirming"`
- `countdown`: `3 | 2 | 1 | 0`
- `conversation: Array<{ role: "ai" | "candidate"; text: string }>` — full chat log

Absorbs logic from:
- `QuestionCard.tsx` → TTS fetch → blob URL → `new Audio()` pattern
- `AudioRecorder.tsx` → `getBestMimeType()`, MediaRecorder, FormData POST to `/answers/{sessionId}/{questionId}`
- `TranscriptConfirm.tsx` → replaced by inline bubble + re-record link

### Modify: `frontend/app/interview/[sessionId]/page.tsx`
Keep session loading + `POST /sessions/{id}/start` + `POST /sessions/{id}/submit`.  
Replace the wizard render with a single `<MeetingRoom session={session} onComplete={handleSubmit} />`.

### Modify: `frontend/app/interview/layout.tsx` (already exists)
Add `bg-slate-900 h-screen overflow-hidden` and hide the Navbar for the interview route so the meeting room fills the full viewport.

---

## Key Implementation Snippets

### Countdown after TTS ends
```ts
audio.onended = () => {
  setPhase("countdown");
  let count = 3;
  setCountdown(count);
  const tick = setInterval(() => {
    count--;
    setCountdown(count);
    if (count <= 0) { clearInterval(tick); startRecording(); }
  }, 1000);
};
```

### Auto-advance after transcript received
```ts
setPhase("confirming");
const timer = setTimeout(() => advanceQuestion(), 2500);
// Store timer ref so Re-record can cancel it
reRecordTimerRef.current = timer;
```

### Interviewer speaking animation
```tsx
<div className="flex gap-1 justify-center mt-2">
  {[0, 1, 2].map((i) => (
    <span
      key={i}
      className="w-2 h-2 bg-white rounded-full animate-bounce"
      style={{ animationDelay: `${i * 150}ms` }}
    />
  ))}
</div>
```

---

## API Calls (unchanged)
| Call | When |
|---|---|
| `POST /sessions/{id}/start` | On entering MeetingRoom |
| `POST /answers/{sessionId}/{questionId}` | After each recording stops |
| `POST /sessions/{id}/submit` | After last answer confirmed |

---

## Verification
1. Log in as candidate → assigned interview → "Start"
2. Meeting room opens full-screen dark — no navbar visible
3. AI interviewer tile shows; question audio plays; bouncing dots animate
4. After audio ends: 3-second countdown appears → mic auto-activates
5. Speak an answer → click Stop → transcript bubble appears in the chat log
6. 2.5s later auto-advances to next question (or Re-record resets it)
7. After last question → submit → done screen
8. Log in as reviewer → candidate results page shows transcripts and scores correctly
