
# Figma Voice Comments Plugin

## Overview

A Figma plugin that lets users leave voice comments on designs instead of written text. Designed for faster, more expressive design feedback and critique. Users can record voice notes, pin them to specific locations on a design, play them back, and reply with voice comments to create threaded audio conversations.

---

## Core Features

### 1. Voice Recording
- Record voice comments directly within Figma
- Visual recording indicator with waveform/level meter
- Max recording duration (e.g., 2 minutes per comment)
- Re-record before submitting

### 2. Pin to Canvas
- Click a location on the canvas to place a voice comment pin
- Pins are visually distinct markers (speaker/microphone icon)
- Pins display the commenter's avatar and a timestamp
- Pins are associated with specific frames/nodes

### 3. Playback
- Click a pin to open the voice comment player
- Play/pause, scrub through audio
- Playback speed control (1x, 1.5x, 2x)
- Waveform visualization during playback

### 4. Threaded Replies
- Reply to an existing voice comment with another voice comment
- Conversation thread view showing all replies in order
- Visual indicator on pins showing reply count

### 5. Comment Management
- List view of all voice comments on the current page
- Filter by author, date, resolved/unresolved
- Mark comments as resolved
- Delete own comments

---

## Technical Architecture

### Figma Plugin Structure

```
figma-voice-comments/
  manifest.json          # Figma plugin manifest
  package.json
  tsconfig.json
  src/
    code.ts              # Plugin sandbox (Figma API access)
    ui/
      App.tsx            # Main UI entry point
      components/
        Recorder.tsx     # Voice recording UI
        Player.tsx       # Audio playback UI
        CommentPin.tsx   # Pin marker component
        ThreadView.tsx   # Threaded replies view
        CommentList.tsx  # All comments list view
      hooks/
        useAudioRecorder.ts
        useAudioPlayer.ts
      styles/
        global.css
  dist/                  # Build output
```

### Tech Stack
- **Language:** TypeScript
- **UI Framework:** React (via Figma plugin UI)
- **Build Tool:** esbuild or Vite
- **Audio:** Web Audio API + MediaRecorder API
- **Storage:** External backend (audio files are too large for Figma plugin data)

### Data Flow

1. **Recording:** Browser MediaRecorder API captures audio in the plugin UI iframe
2. **Storage:** Audio blobs are uploaded to a cloud backend (e.g., Supabase Storage, S3, or Firebase)
3. **Metadata:** Comment metadata (position, author, timestamp, audio URL, thread ID) stored in a backend database
4. **Figma Nodes:** Pins are placed as annotations tied to node IDs or (x, y) coordinates on the canvas
5. **Playback:** Audio streamed/fetched from cloud storage on demand

### Data Model

```
VoiceComment {
  id: string
  fileId: string            // Figma file ID
  pageId: string            // Figma page ID
  nodeId?: string           // Optional: attached Figma node
  x: number                 // Canvas position
  y: number                 // Canvas position
  authorId: string
  authorName: string
  authorAvatarUrl?: string
  audioUrl: string          // Cloud storage URL
  durationSeconds: number
  parentCommentId?: string  // For threaded replies (null = root comment)
  resolved: boolean
  createdAt: timestamp
}
```

### Backend (Lightweight API)

- **Auth:** Figma OAuth or simple token-based auth
- **Endpoints:**
  - `POST /comments` — create a voice comment (upload audio + metadata)
  - `GET /comments?fileId=X&pageId=Y` — list comments for a page
  - `GET /comments/:id/replies` — get replies for a comment
  - `PATCH /comments/:id` — resolve/unresolve
  - `DELETE /comments/:id` — delete a comment
- **Storage:** Cloud object storage for audio files
- **Database:** PostgreSQL or SQLite (via Supabase, PlanetScale, etc.)

---

## UI/UX Flow

### Recording a Comment
1. User clicks "New Voice Comment" button in the plugin panel
2. User clicks a spot on the canvas to set the pin location
3. Recording UI appears with a record button
4. User records their voice feedback
5. User previews and confirms, or re-records
6. Comment is saved and pin appears on canvas

### Listening & Replying
1. User clicks a pin on the canvas (or selects from the comment list)
2. Player UI opens showing the waveform and playback controls
3. User listens to the comment
4. User can click "Reply" to record a voice reply
5. Thread view shows the full conversation

### Managing Comments
1. Sidebar lists all voice comments for the current page
2. Each entry shows: author, duration, timestamp, reply count
3. Clicking an entry navigates to the pin location and opens the player
4. Comments can be marked resolved or deleted

---

## Implementation Phases

### Phase 1: Foundation
- [ ] Set up Figma plugin project (manifest, build pipeline, TypeScript)
- [ ] Basic plugin UI shell with React
- [ ] Audio recording via MediaRecorder API
- [ ] Audio playback with basic controls
- [ ] Local-only prototype (store audio as base64 in plugin data for testing)

### Phase 2: Pins & Canvas Integration
- [ ] Place comment pins on the canvas via click
- [ ] Render pin markers in the plugin UI
- [ ] Associate comments with canvas coordinates and node IDs
- [ ] Navigate to pin location on comment select

### Phase 3: Backend & Persistence
- [ ] Set up cloud backend (API + storage + database)
- [ ] Upload audio to cloud storage
- [ ] CRUD operations for comments
- [ ] Auth flow (Figma user identity)

### Phase 4: Threads & Collaboration
- [ ] Threaded replies on voice comments
- [ ] Reply count badges on pins
- [ ] Resolve/unresolve workflow
- [ ] Real-time or polling updates for new comments

### Phase 5: Polish
- [ ] Waveform visualization (recording + playback)
- [ ] Playback speed control
- [ ] Filter and search comments
- [ ] Keyboard shortcuts
- [ ] Responsive and accessible UI
- [ ] Error handling and edge cases

---

## Open Questions

- **Storage limits:** What's the max audio duration/file size per comment?
- **Backend choice:** Self-hosted vs. managed (Supabase, Firebase)?
- **Offline support:** Cache audio for offline playback?
- **Notifications:** Alert users when new voice comments are added?
- **Transcription:** Auto-transcribe voice to text as a fallback/accessibility feature?
- **Permissions:** Who can delete/resolve comments — author only or any collaborator?
