# Plan 002: OLV API Migration

**Date**: 2026-02-04  
**Status**: Completed  
**Triggered by**: Daily Gospel fetching stopped working (USCCB HTML structure changed)

## Problem

The original implementation scraped HTML from `bible.usccb.org` and used regex patterns to extract the Gospel reference. This approach was brittle and broke when the USCCB website structure changed.

### Original Flow

```
Phone → USCCB HTML → Regex parse → Get reference → Lookup local Bible → Send to watch
```

### Failure Point

Multiple regex patterns were tried:
1. `/Gospel<\/h3>[\s\S]*?\[([^\]]+)\]/i`
2. `/id="gospel"[\s\S]*?>([A-Za-z0-9\s]+\d+:\d+[-–]?\d*)/i`
3. `/<h3[^>]*>Gospel<\/h3>[\s\S]*?<a[^>]*>([^<]+)<\/a>/i`

All failed due to HTML structure changes.

## Solution

Switch to the OLV Reading API which provides clean JSON with full reading text included.

### New API

```
GET https://olv-reading-app.onrender.com/api/readings/MMDDYY?lang=en
```

### Response Format

```json
{
  "success": true,
  "data": {
    "date": "020426",
    "lang": "en",
    "title": "Wednesday of the Fourth Week in Ordinary Time",
    "readings": [
      {
        "title": "Reading 1",
        "citation": "2 Samuel 24:2, 9-17",
        "content": "King David said to Joab..."
      },
      {
        "title": "Responsorial Psalm",
        "citation": "Psalm 32:1-2, 5, 6, 7",
        "content": "R. Lord, forgive the wrong..."
      },
      {
        "title": "Alleluia",
        "citation": "John 10:27",
        "content": "R. Alleluia, alleluia..."
      },
      {
        "title": "Gospel",
        "citation": "Mark 6:1-6",
        "content": "Jesus departed from there..."
      }
    ]
  }
}
```

## Changes Made

### 1. Cache Structure Update

```javascript
// Before
var dailyGospelCache = {
  dateKey: null,
  reference: null,
  bookId: null,
  chapter: null,
  startVerse: null,
  endVerse: null
};

// After
var dailyGospelCache = {
  dateKey: null,
  reference: null,
  content: null,        // Full text from API
  liturgyTitle: null    // e.g., "Wednesday of the Fourth Week..."
};
```

### 2. URL Builder

```javascript
// Before: getUSCCBUrl()
return 'https://bible.usccb.org/bible/readings/' + mm + dd + yy + '.cfm';

// After: getReadingApiUrl()
return 'https://olv-reading-app.onrender.com/api/readings/' + mm + dd + yy + '?lang=en';
```

### 3. Fetch Function

- **Before**: Parse HTML with regex, extract reference, lookup local Bible JSON
- **After**: Parse JSON response, find Gospel reading, use content directly

### 4. Request Handler

```javascript
// Before
var passageText = extractPassage(bookId, chapter, startVerse, endVerse);

// After
var passageText = gospelData.content;
```

## Benefits

| Aspect | Before (USCCB) | After (OLV API) |
|--------|----------------|-----------------|
| Data format | HTML (fragile) | Clean JSON |
| Text source | Local Bible files | API provides directly |
| Reliability | Breaks on HTML changes | Stable API contract |
| Error handling | Multiple regex fallbacks | Simple JSON parsing |
| Future expansion | Gospel only | All readings available |

## Files Modified

- `src/pkjs/index.js`
  - `getReadingApiUrl()` (renamed from `getUSCCBUrl()`)
  - `fetchDailyGospel()` (rewritten)
  - `handleDailyGospelRequest()` (simplified)
  - `dailyGospelCache` structure (updated)

## Testing

- Verify API returns expected JSON structure
- Confirm Gospel reading is correctly extracted
- Test offline fallback with cached data
- Confirm text displays correctly on watch

## Future Considerations

The API returns all readings (Reading 1, Psalm, Alleluia, Gospel). Could expand the app to show:
- Full Liturgy of the Word
- Selection menu for which reading to view
- Liturgical day title display
