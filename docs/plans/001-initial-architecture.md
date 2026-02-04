# Plan 001: Initial Architecture

**Date**: 2026-02-03  
**Status**: Completed  
**Agent Session**: `333a4053`

## Overview

Build a Pebble New Testament reader: list-view navigation by book (and chapter), RSVP speed-reading mode for passages, and a Daily Gospel that follows the USCCB daily reference while rendering text from a bundled Douay‑Rheims dataset (no internet needed for the Bible text).

## Goals

- **NT library**: all 27 New Testament books available from a list view
- **Reading UX**: primary reading is RSVP (rapid serial visual presentation) for small screens
- **Daily Gospel**: a dedicated entry that derives the day's Gospel reference from USCCB, but renders the text from bundled Douay‑Rheims NT
- **Offline constraints**: no internet required for Bible text; phone connection is OK

## Architecture

```
┌─────────────────┐     Bluetooth      ┌─────────────────┐
│   Pebble Watch  │◄──────────────────►│   Phone (PKJS)  │
│       (C)       │    AppMessage      │   (JavaScript)  │
├─────────────────┤                    ├─────────────────┤
│ • Menu UI       │                    │ • Bible JSON    │
│ • RSVP Reader   │                    │ • USCCB Fetch   │
│ • Navigation    │                    │ • Text Segment  │
└─────────────────┘                    └─────────────────┘
```

### Data Flow

```mermaid
sequenceDiagram
  participant Watch as PebbleWatch_C
  participant Phone as Phone_PKJS
  participant USCCB as USCCB_Web

  Watch->>Phone: REQUEST_PASSAGE(bookId,chapter,startVerse,endVerse,segment)
  Phone->>Phone: Load book JSON, slice verses, sanitize text, segment
  Phone-->>Watch: PASSAGE_TEXT(title,segmentText,segmentIndex,totalSegments)

  Watch->>Phone: REQUEST_DAILY_GOSPEL()
  Phone->>USCCB: GET /bible/readings/MMDDYY.cfm
  USCCB-->>Phone: HTML
  Phone->>Phone: Parse Gospel ref (e.g., Mark 6:1-6)
  Phone->>Phone: Extract verses from bundled Douay‑Rheims
  Phone-->>Watch: PASSAGE_TEXT(title,segmentText,segmentIndex,totalSegments,meta)
```

## Implementation Tasks

| ID | Task | Status |
|----|------|--------|
| scaffold-app | Create new Pebble app folder with proper package.json | ✅ Completed |
| bundle-nt-data | Add Douay‑Rheims NT JSON data files (27 books) | ✅ Completed |
| pkjs-passage-service | Implement phone-side passage extraction + segmentation | ✅ Completed |
| pkjs-usccb-daily-gospel | Implement USCCB daily page fetch, Gospel parsing, caching | ✅ Completed |
| watch-ui-menus | Implement watch-side list views (main menu + chapter list) | ✅ Completed |
| watch-reader-window | Implement RSVP reader window with segment navigation | ✅ Completed |
| settings-rsvp | Add settings page for RSVP configuration | ✅ Completed |
| emulator-test | Smoke test on emulator (basalt + aplite) | ✅ Completed |

## Project Structure

```
nt-reader/
├── package.json              # Pebble app metadata + messageKeys
├── wscript                   # WAF build configuration
├── src/
│   ├── c/                    # Watch-side C code
│   │   ├── nt_reader.c       # Main app entry
│   │   ├── books_menu.c      # Book/chapter selection UI
│   │   ├── reader_window.c   # Passage display
│   │   └── rsvp_reader.c     # RSVP speed-reading mode
│   └── pkjs/                 # Phone-side JavaScript
│       ├── index.js          # Message handling & API calls
│       └── bible/nt/         # Bundled Douay-Rheims NT (27 JSON files)
└── resources/
    └── icon.png              # App icon
```

## AppMessage Protocol

### Watch → Phone

| Key | Type | Description |
|-----|------|-------------|
| `REQ_KIND` | int | 1=PASSAGE, 2=DAILY_GOSPEL |
| `REQ_BOOK_ID` | int | 0–26 (Matthew–Revelation) |
| `REQ_CHAPTER` | int | Chapter number |
| `REQ_START_VERSE` | int | Start verse (0 = full chapter) |
| `REQ_END_VERSE` | int | End verse (0 = to end) |
| `REQ_SEGMENT` | int | Segment index for pagination |

### Phone → Watch

| Key | Type | Description |
|-----|------|-------------|
| `RESP_OK` | int | 0/1 success flag |
| `RESP_ERROR` | string | Error message if failed |
| `RESP_TITLE` | string | Display title (e.g., "Mark 6:1-6") |
| `RESP_TEXT` | string | Text chunk for RSVP |
| `RESP_SEGMENT_INDEX` | int | Current segment |
| `RESP_SEGMENTS_TOTAL` | int | Total segments |

## Chunking Rules

To stay within Aplite memory limits:
- Max **~100 words** per chunk (conservative: 350 chars / 100 words)
- Max **~380 characters** per payload
- Phone computes `totalSegments` and sends segments on demand
- **Punctuation-aware splitting**: chunks prefer to end at sentence boundaries (`.` `?` `!`), then clause boundaries (`;` `:`), then commas, to avoid cutting mid-sentence

## Technical Notes

- **Lazy loading**: Books loaded on-demand, cached in memory
- **localStorage**: Daily Gospel cached for offline fallback
- **Reference parsing**: Handles verse suffixes like "12a" → "12"
- **Multi-part readings**: Takes first contiguous range, notes "(partial)" if needed

## Outcome

Successfully delivered a functional NT Reader with:
- Browse all 27 NT books by chapter
- RSVP playback with configurable speed
- Daily Gospel with USCCB reference + Douay-Rheims text
- Works on all Pebble platforms
