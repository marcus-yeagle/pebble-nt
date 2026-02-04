/**
 * NT Reader - Phone-side JavaScript
 * 
 * Handles Bible passage extraction from bundled Douay-Rheims NT
 * and daily Gospel from OLV Reading API.
 */

// Request kinds (must match watch-side)
var REQ_KIND_PASSAGE = 1;
var REQ_KIND_DAILY_GOSPEL = 2;

// Chunk limits for watch memory constraints
// Aplite has ~380 char / ~110 word limit; keep conservative
var MAX_CHUNK_CHARS = 350;
var MAX_CHUNK_WORDS = 100;

// NT book metadata: id, displayName, filename, chapters
var NT_BOOKS = [
  { id: 0, name: 'Matthew', file: 'Matthew', chapters: 28 },
  { id: 1, name: 'Mark', file: 'Mark', chapters: 16 },
  { id: 2, name: 'Luke', file: 'Luke', chapters: 24 },
  { id: 3, name: 'John', file: 'John', chapters: 21 },
  { id: 4, name: 'Acts', file: 'Acts', chapters: 28 },
  { id: 5, name: 'Romans', file: 'Romans', chapters: 16 },
  { id: 6, name: '1 Corinthians', file: '1_Corinthians', chapters: 16 },
  { id: 7, name: '2 Corinthians', file: '2_Corinthians', chapters: 13 },
  { id: 8, name: 'Galatians', file: 'Galatians', chapters: 6 },
  { id: 9, name: 'Ephesians', file: 'Ephesians', chapters: 6 },
  { id: 10, name: 'Philippians', file: 'Philippians', chapters: 4 },
  { id: 11, name: 'Colossians', file: 'Colossians', chapters: 4 },
  { id: 12, name: '1 Thessalonians', file: '1_Thessalonians', chapters: 5 },
  { id: 13, name: '2 Thessalonians', file: '2_Thessalonians', chapters: 3 },
  { id: 14, name: '1 Timothy', file: '1_Timothy', chapters: 6 },
  { id: 15, name: '2 Timothy', file: '2_Timothy', chapters: 4 },
  { id: 16, name: 'Titus', file: 'Titus', chapters: 3 },
  { id: 17, name: 'Philemon', file: 'Philemon', chapters: 1 },
  { id: 18, name: 'Hebrews', file: 'Hebrews', chapters: 13 },
  { id: 19, name: 'James', file: 'James', chapters: 5 },
  { id: 20, name: '1 Peter', file: '1_Peter', chapters: 5 },
  { id: 21, name: '2 Peter', file: '2_Peter', chapters: 3 },
  { id: 22, name: '1 John', file: '1_John', chapters: 5 },
  { id: 23, name: '2 John', file: '2_John', chapters: 1 },
  { id: 24, name: '3 John', file: '3_John', chapters: 1 },
  { id: 25, name: 'Jude', file: 'Jude', chapters: 1 },
  { id: 26, name: 'Revelation', file: 'Revelation', chapters: 22 }
];

// Book name aliases for parsing references
var BOOK_ALIASES = {
  'matthew': 0, 'matt': 0, 'mt': 0,
  'mark': 1, 'mk': 1,
  'luke': 2, 'lk': 2,
  'john': 3, 'jn': 3,
  'acts': 4,
  'romans': 5, 'rom': 5,
  '1 corinthians': 6, '1 cor': 6, '1cor': 6,
  '2 corinthians': 7, '2 cor': 7, '2cor': 7,
  'galatians': 8, 'gal': 8,
  'ephesians': 9, 'eph': 9,
  'philippians': 10, 'phil': 10,
  'colossians': 11, 'col': 11,
  '1 thessalonians': 12, '1 thess': 12, '1thess': 12,
  '2 thessalonians': 13, '2 thess': 13, '2thess': 13,
  '1 timothy': 14, '1 tim': 14, '1tim': 14,
  '2 timothy': 15, '2 tim': 15, '2tim': 15,
  'titus': 16,
  'philemon': 17, 'phlm': 17,
  'hebrews': 18, 'heb': 18,
  'james': 19, 'jas': 19,
  '1 peter': 20, '1 pet': 20, '1pet': 20,
  '2 peter': 21, '2 pet': 21, '2pet': 21,
  '1 john': 22, '1 jn': 22, '1jn': 22,
  '2 john': 23, '2 jn': 23, '2jn': 23,
  '3 john': 24, '3 jn': 24, '3jn': 24,
  'jude': 25,
  'revelation': 26, 'rev': 26, 'apocalypse': 26
};

// Cache for loaded book data
var bookCache = {};

// Daily gospel cache
var dailyGospelCache = {
  dateKey: null,
  reference: null,
  content: null,
  liturgyTitle: null
};

/**
 * Load a book's JSON data (cached)
 */
function loadBook(bookId) {
  if (bookCache[bookId]) {
    return bookCache[bookId];
  }
  
  var book = NT_BOOKS[bookId];
  if (!book) {
    console.log('Invalid book ID: ' + bookId);
    return null;
  }
  
  try {
    var bookData = require('./bible/nt/' + book.file + '.json');
    bookCache[bookId] = bookData;
    console.log('Loaded book: ' + book.name);
    return bookData;
  } catch (e) {
    console.log('Failed to load book ' + book.name + ': ' + e);
    return null;
  }
}

/**
 * Sanitize verse text: remove footnote markers, collapse whitespace
 */
function sanitizeText(text) {
  if (!text) return '';
  
  // Remove asterisk footnote markers
  text = text.replace(/\*+/g, '');
  
  // Collapse multiple spaces
  text = text.replace(/\s+/g, ' ');
  
  // Trim
  return text.trim();
}

/**
 * Extract passage text from a book
 */
function extractPassage(bookId, chapter, startVerse, endVerse) {
  var bookData = loadBook(bookId);
  if (!bookData) {
    return null;
  }
  
  var chapterKey = String(chapter);
  var chapterData = bookData[chapterKey];
  if (!chapterData) {
    console.log('Chapter ' + chapter + ' not found');
    return null;
  }
  
  // Get verse numbers in the chapter
  var verseNums = Object.keys(chapterData).map(function(v) { 
    return parseInt(v, 10); 
  }).sort(function(a, b) { return a - b; });
  
  if (verseNums.length === 0) {
    return null;
  }
  
  // Determine range
  var start = startVerse > 0 ? startVerse : verseNums[0];
  var end = endVerse > 0 ? endVerse : verseNums[verseNums.length - 1];
  
  // Collect verses
  var verses = [];
  for (var i = 0; i < verseNums.length; i++) {
    var vnum = verseNums[i];
    if (vnum >= start && vnum <= end) {
      var text = chapterData[String(vnum)];
      if (text) {
        verses.push(sanitizeText(text));
      }
    }
  }
  
  return verses.join(' ');
}

// ============================================================================
// Punctuation-aware segmentation helpers
// ============================================================================

// Break priority levels (higher = better place to cut)
var BREAK_HARD = 3;    // Sentence end: . ? ! …
var BREAK_MEDIUM = 2;  // Clause end: ; :
var BREAK_SOFT = 1;    // Phrase end: ,
var BREAK_NONE = 0;    // No punctuation

// Minimum fill ratio to accept a punctuation cut (avoid tiny segments)
var MIN_FILL_RATIO = 0.5;

// Known abbreviations that end with '.' but aren't sentence ends
// Common in biblical/liturgical text
var KNOWN_ABBREVIATIONS = [
  'Mr.', 'Mrs.', 'Ms.', 'Dr.', 'St.', 'Fr.', 'Rev.', 'Msgr.',
  'Mt.', 'Mk.', 'Lk.', 'Jn.', 'Rom.', 'Cor.', 'Gal.', 'Eph.',
  'Phil.', 'Col.', 'Thess.', 'Tim.', 'Heb.', 'Jas.', 'Pet.',
  'R.', 'V.', 'cf.', 'etc.', 'i.e.', 'e.g.', 'vs.', 'v.',
  'ch.', 'no.', 'No.', 'vol.', 'Vol.', 'p.', 'pp.'
];

// Trailing closers that can follow sentence-end punctuation
var TRAILING_CLOSERS = /["\"\'\'\)\]\}]+$/;

/**
 * Strip trailing quote/bracket closers from a word to expose the punctuation
 * E.g., 'world."' -> 'world.' so we can detect the period
 */
function stripTrailingClosers(word) {
  return word.replace(TRAILING_CLOSERS, '');
}

/**
 * Check if a word is a known abbreviation (shouldn't be treated as sentence end)
 */
function isAbbreviation(word) {
  // Strip closers first
  var stripped = stripTrailingClosers(word);
  
  for (var i = 0; i < KNOWN_ABBREVIATIONS.length; i++) {
    if (stripped === KNOWN_ABBREVIATIONS[i]) {
      return true;
    }
    // Also check case-insensitive for common ones
    if (stripped.toLowerCase() === KNOWN_ABBREVIATIONS[i].toLowerCase()) {
      return true;
    }
  }
  return false;
}

/**
 * Classify the break priority of a word based on its trailing punctuation
 * Returns BREAK_HARD, BREAK_MEDIUM, BREAK_SOFT, or BREAK_NONE
 */
function classifyBreak(word) {
  if (!word || word.length === 0) {
    return BREAK_NONE;
  }
  
  // Strip trailing closers to see the actual punctuation
  var stripped = stripTrailingClosers(word);
  if (stripped.length === 0) {
    return BREAK_NONE;
  }
  
  var lastChar = stripped.charAt(stripped.length - 1);
  
  // Hard stop: sentence-ending punctuation
  if (lastChar === '.' || lastChar === '?' || lastChar === '!' || lastChar === '…') {
    // Check for abbreviations (period only)
    if (lastChar === '.' && isAbbreviation(word)) {
      return BREAK_NONE;
    }
    return BREAK_HARD;
  }
  
  // Medium: clause-ending punctuation
  if (lastChar === ';' || lastChar === ':') {
    return BREAK_MEDIUM;
  }
  
  // Soft: comma
  if (lastChar === ',') {
    return BREAK_SOFT;
  }
  
  return BREAK_NONE;
}

/**
 * Segment text into watch-sized chunks with punctuation-aware breaking.
 * 
 * Algorithm:
 * 1. Fill a candidate segment until adding another word would exceed limits
 * 2. Backtrack to find the best punctuation boundary (sentence > clause > comma)
 * 3. Only accept the punctuation cut if segment stays reasonably full (>=50%)
 * 4. If no good punctuation found, use the full candidate (current behavior)
 */
function segmentText(text) {
  if (!text || text.length === 0) {
    return [];
  }
  
  var words = text.split(/\s+/);
  if (words.length === 0) {
    return [];
  }
  
  var segments = [];
  var startIdx = 0;
  
  while (startIdx < words.length) {
    // Step 1: Fill candidate segment until we hit limits
    var candidateWords = [];
    var candidateLength = 0;
    var idx = startIdx;
    
    while (idx < words.length) {
      var word = words[idx];
      var wordLen = word.length + (candidateWords.length > 0 ? 1 : 0); // +1 for space except first word
      
      // Would adding this word exceed limits?
      if (candidateWords.length >= MAX_CHUNK_WORDS ||
          (candidateLength + wordLen > MAX_CHUNK_CHARS && candidateWords.length > 0)) {
        break;
      }
      
      candidateWords.push(word);
      candidateLength += wordLen;
      idx++;
    }
    
    // If we've consumed all remaining words, just use them
    if (idx >= words.length) {
      segments.push(candidateWords.join(' '));
      break;
    }
    
    // Step 2: Backtrack to find best punctuation boundary
    var bestCutIdx = -1;
    var bestPriority = BREAK_NONE;
    
    // Calculate minimum acceptable length (to avoid tiny segments)
    var minChars = Math.floor(MAX_CHUNK_CHARS * MIN_FILL_RATIO);
    var minWords = Math.floor(MAX_CHUNK_WORDS * MIN_FILL_RATIO);
    
    // Build prefix lengths for quick checking
    var prefixLen = 0;
    for (var i = 0; i < candidateWords.length; i++) {
      prefixLen += candidateWords[i].length + (i > 0 ? 1 : 0);
      
      // Check if cutting after this word meets minimum fill requirement
      var wordCount = i + 1;
      if (prefixLen >= minChars || wordCount >= minWords) {
        var priority = classifyBreak(candidateWords[i]);
        
        // Prefer higher priority, and among same priority prefer later (fuller segment)
        if (priority > bestPriority || (priority === bestPriority && priority > BREAK_NONE)) {
          bestPriority = priority;
          bestCutIdx = i;
        }
      }
    }
    
    // Step 3: Decide where to cut
    var cutIdx;
    if (bestCutIdx >= 0 && bestPriority > BREAK_NONE) {
      // Use punctuation boundary
      cutIdx = bestCutIdx;
    } else {
      // No good punctuation found, use full candidate
      cutIdx = candidateWords.length - 1;
    }
    
    // Extract segment up to and including cutIdx
    var segmentWords = candidateWords.slice(0, cutIdx + 1);
    segments.push(segmentWords.join(' '));
    
    // Move start index forward
    startIdx = startIdx + cutIdx + 1;
  }
  
  return segments;
}

/**
 * Build a reference title string
 */
function buildTitle(bookId, chapter, startVerse, endVerse) {
  var book = NT_BOOKS[bookId];
  if (!book) return 'Unknown';
  
  var title = book.name + ' ' + chapter;
  if (startVerse > 0 && endVerse > 0) {
    if (startVerse === endVerse) {
      title += ':' + startVerse;
    } else {
      title += ':' + startVerse + '-' + endVerse;
    }
  } else if (startVerse > 0) {
    title += ':' + startVerse + '+';
  }
  
  return title;
}

/**
 * Send passage response to watch
 */
function sendPassageResponse(bookId, chapter, startVerse, endVerse, segment, segments) {
  var title = buildTitle(bookId, chapter, startVerse, endVerse);
  var text = segments.length > segment ? segments[segment] : '';
  
  var message = {
    'RESP_OK': 1,
    'RESP_TITLE': title,
    'RESP_TEXT': text,
    'RESP_BOOK_ID': bookId,
    'RESP_CHAPTER': chapter,
    'RESP_START_VERSE': startVerse,
    'RESP_END_VERSE': endVerse,
    'RESP_SEGMENT_INDEX': segment,
    'RESP_SEGMENTS_TOTAL': segments.length
  };
  
  console.log('Sending passage: ' + title + ' seg ' + (segment + 1) + '/' + segments.length + ' (' + text.length + ' chars)');
  
  Pebble.sendAppMessage(message, function() {
    console.log('Passage sent successfully');
  }, function(e) {
    console.log('Failed to send passage: ' + JSON.stringify(e));
  });
}

/**
 * Send error response to watch
 */
function sendErrorResponse(errorMessage) {
  Pebble.sendAppMessage({
    'RESP_OK': 0,
    'RESP_ERROR': errorMessage
  }, function() {}, function(e) {
    console.log('Failed to send error: ' + JSON.stringify(e));
  });
}

/**
 * Handle passage request from watch
 */
function handlePassageRequest(bookId, chapter, startVerse, endVerse, segment) {
  console.log('Passage request: book=' + bookId + ' ch=' + chapter + ' v=' + startVerse + '-' + endVerse + ' seg=' + segment);
  
  // Extract passage text
  var passageText = extractPassage(bookId, chapter, startVerse, endVerse);
  if (!passageText) {
    sendErrorResponse('Passage not found');
    return;
  }
  
  // Segment for watch
  var segments = segmentText(passageText);
  if (segments.length === 0) {
    sendErrorResponse('Empty passage');
    return;
  }
  
  // Validate segment index
  if (segment >= segments.length) {
    segment = segments.length - 1;
  }
  
  // Send response
  sendPassageResponse(bookId, chapter, startVerse, endVerse, segment, segments);
}

/**
 * Parse a Bible reference string (e.g., "Mark 6:1-6")
 */
function parseReference(refString) {
  if (!refString) return null;
  
  // Normalize
  var ref = refString.toLowerCase().trim();
  
  // Pattern: book chapter:startVerse-endVerse (or variations)
  // E.g., "Mark 6:1-6", "John 3:16", "Matthew 5"
  var match = ref.match(/^(\d?\s*[a-z]+)\s+(\d+)(?::(\d+)(?:\s*[-–]\s*(\d+))?)?/i);
  
  if (!match) {
    console.log('Could not parse reference: ' + refString);
    return null;
  }
  
  var bookName = match[1].trim();
  var chapter = parseInt(match[2], 10);
  var startVerse = match[3] ? parseInt(match[3], 10) : 0;
  var endVerse = match[4] ? parseInt(match[4], 10) : (startVerse > 0 ? startVerse : 0);
  
  // Handle verse suffixes like "12a" by stripping non-digits
  if (startVerse > 0 && isNaN(startVerse)) {
    startVerse = parseInt(String(match[3]).replace(/\D/g, ''), 10) || 0;
  }
  if (endVerse > 0 && isNaN(endVerse)) {
    endVerse = parseInt(String(match[4]).replace(/\D/g, ''), 10) || 0;
  }
  
  // Look up book ID
  var bookId = BOOK_ALIASES[bookName];
  if (bookId === undefined) {
    // Try without the number prefix for books like "1 John"
    for (var alias in BOOK_ALIASES) {
      if (bookName.indexOf(alias) === 0 || alias.indexOf(bookName) === 0) {
        bookId = BOOK_ALIASES[alias];
        break;
      }
    }
  }
  
  if (bookId === undefined) {
    console.log('Unknown book: ' + bookName);
    return null;
  }
  
  return {
    bookId: bookId,
    chapter: chapter,
    startVerse: startVerse,
    endVerse: endVerse
  };
}

/**
 * Get today's date key for caching
 */
function getTodayKey() {
  var d = new Date();
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

/**
 * Build OLV Reading API URL for today
 */
function getReadingApiUrl() {
  var d = new Date();
  var mm = String(d.getMonth() + 1).padStart(2, '0');
  var dd = String(d.getDate()).padStart(2, '0');
  var yy = String(d.getFullYear()).slice(-2);
  return 'https://olv-reading-app.onrender.com/api/readings/' + mm + dd + yy + '?lang=en';
}

/**
 * Fetch daily Gospel from OLV Reading API
 */
function fetchDailyGospel(callback) {
  var todayKey = getTodayKey();
  
  // Check cache
  if (dailyGospelCache.dateKey === todayKey && dailyGospelCache.content) {
    console.log('Using cached daily gospel: ' + dailyGospelCache.reference);
    callback(null, dailyGospelCache);
    return;
  }
  
  var url = getReadingApiUrl();
  console.log('Fetching daily readings: ' + url);
  
  var xhr = new XMLHttpRequest();
  xhr.open('GET', url, true);
  xhr.timeout = 15000;
  
  xhr.onload = function() {
    if (xhr.status === 200) {
      try {
        var response = JSON.parse(xhr.responseText);
        
        if (response.success && response.data && response.data.readings) {
          // Find the Gospel reading
          var gospel = null;
          for (var i = 0; i < response.data.readings.length; i++) {
            if (response.data.readings[i].title === 'Gospel') {
              gospel = response.data.readings[i];
              break;
            }
          }
          
          if (gospel && gospel.content) {
            console.log('Found Gospel: ' + gospel.citation);
            
            // Cache it with content directly from API
            dailyGospelCache.dateKey = todayKey;
            dailyGospelCache.reference = gospel.citation;
            dailyGospelCache.content = gospel.content;
            dailyGospelCache.liturgyTitle = response.data.title;
            
            // Save to localStorage for offline fallback
            try {
              localStorage.setItem('daily_gospel_cache', JSON.stringify(dailyGospelCache));
            } catch (e) {}
            
            callback(null, dailyGospelCache);
          } else {
            callback('Gospel reading not found in response');
          }
        } else {
          callback('Invalid API response');
        }
      } catch (e) {
        console.log('JSON parse error: ' + e);
        callback('Failed to parse API response');
      }
    } else {
      callback('API fetch failed: ' + xhr.status);
    }
  };
  
  xhr.onerror = function() {
    console.log('Network error fetching readings');
    // Try localStorage fallback
    try {
      var cached = localStorage.getItem('daily_gospel_cache');
      if (cached) {
        var data = JSON.parse(cached);
        console.log('Using offline cached gospel: ' + data.reference);
        callback(null, data);
        return;
      }
    } catch (e) {}
    callback('Network error');
  };
  
  xhr.ontimeout = function() {
    console.log('Timeout fetching readings');
    // Try localStorage fallback
    try {
      var cached = localStorage.getItem('daily_gospel_cache');
      if (cached) {
        var data = JSON.parse(cached);
        console.log('Using offline cached gospel (timeout): ' + data.reference);
        callback(null, data);
        return;
      }
    } catch (e) {}
    callback('Request timed out');
  };
  
  xhr.send();
}

/**
 * Handle daily Gospel request from watch
 */
function handleDailyGospelRequest(segment) {
  console.log('Daily Gospel request: seg=' + segment);
  
  fetchDailyGospel(function(err, gospelData) {
    if (err) {
      sendErrorResponse(err);
      return;
    }
    
    // Use content directly from API
    var passageText = gospelData.content;
    
    if (!passageText) {
      sendErrorResponse('Gospel passage not found');
      return;
    }
    
    // Segment for watch
    var segments = segmentText(passageText);
    if (segments.length === 0) {
      sendErrorResponse('Empty Gospel passage');
      return;
    }
    
    // Validate segment index
    if (segment >= segments.length) {
      segment = segments.length - 1;
    }
    
    // Build title with "Daily:" prefix and citation
    var title = 'Daily: ' + gospelData.reference;
    
    var text = segments[segment];
    
    var message = {
      'RESP_OK': 1,
      'RESP_TITLE': title,
      'RESP_TEXT': text,
      'RESP_BOOK_ID': 0,
      'RESP_CHAPTER': 0,
      'RESP_START_VERSE': 0,
      'RESP_END_VERSE': 0,
      'RESP_SEGMENT_INDEX': segment,
      'RESP_SEGMENTS_TOTAL': segments.length
    };
    
    console.log('Sending daily gospel: ' + title + ' seg ' + (segment + 1) + '/' + segments.length);
    
    Pebble.sendAppMessage(message, function() {
      console.log('Daily gospel sent successfully');
    }, function(e) {
      console.log('Failed to send daily gospel: ' + JSON.stringify(e));
    });
  });
}

/**
 * Send ready status to watch
 */
function sendReadyStatus() {
  var message = { 'READY_STATUS': 1 };
  
  // Include RSVP settings from localStorage if available
  try {
    var rsvpWpm = parseInt(localStorage.getItem('rsvp_wpm')) || 300;
    var rsvpWordsPerChunk = parseInt(localStorage.getItem('rsvp_words_per_chunk')) || 1;
    var rsvpPauseOnPunctuation = localStorage.getItem('rsvp_pause_on_punctuation') !== 'false';
    var rsvpSkipWords = parseInt(localStorage.getItem('rsvp_skip_words')) || 5;
    var rsvpShowProgress = localStorage.getItem('rsvp_show_progress') === 'true';
    
    message['RSVP_WPM'] = rsvpWpm;
    message['RSVP_WORDS_PER_CHUNK'] = rsvpWordsPerChunk;
    message['RSVP_PAUSE_ON_PUNCTUATION'] = rsvpPauseOnPunctuation ? 1 : 0;
    message['RSVP_SKIP_WORDS'] = rsvpSkipWords;
    message['RSVP_SHOW_PROGRESS'] = rsvpShowProgress ? 1 : 0;
  } catch (e) {}
  
  Pebble.sendAppMessage(message, function() {
    console.log('Ready status sent');
  }, function(e) {
    console.log('Failed to send ready status: ' + JSON.stringify(e));
  });
}

// Pebble event handlers

Pebble.addEventListener('ready', function() {
  console.log('PebbleKit JS ready - NT Reader');
  sendReadyStatus();
});

Pebble.addEventListener('appmessage', function(e) {
  console.log('Received message from watch');
  
  var payload = e.payload;
  var reqKind = payload.REQ_KIND;
  
  if (reqKind === REQ_KIND_PASSAGE) {
    var bookId = payload.REQ_BOOK_ID || 0;
    var chapter = payload.REQ_CHAPTER || 1;
    var startVerse = payload.REQ_START_VERSE || 0;
    var endVerse = payload.REQ_END_VERSE || 0;
    var segment = payload.REQ_SEGMENT || 0;
    
    handlePassageRequest(bookId, chapter, startVerse, endVerse, segment);
  } else if (reqKind === REQ_KIND_DAILY_GOSPEL) {
    var segment = payload.REQ_SEGMENT || 0;
    handleDailyGospelRequest(segment);
  } else {
    console.log('Unknown request kind: ' + reqKind);
  }
});

Pebble.addEventListener('showConfiguration', function() {
  var rsvpWpm = localStorage.getItem('rsvp_wpm') || '300';
  var rsvpWordsPerChunk = localStorage.getItem('rsvp_words_per_chunk') || '1';
  var rsvpPauseOnPunctuation = localStorage.getItem('rsvp_pause_on_punctuation') !== 'false';
  var rsvpSkipWords = localStorage.getItem('rsvp_skip_words') || '5';
  var rsvpShowProgress = localStorage.getItem('rsvp_show_progress') === 'true';
  
  var configHtml = getConfigPageHtml(rsvpWpm, rsvpWordsPerChunk, rsvpPauseOnPunctuation, rsvpSkipWords, rsvpShowProgress);
  var url = 'data:text/html,' + encodeURIComponent(configHtml);
  
  console.log('Opening configuration page');
  Pebble.openURL(url);
});

Pebble.addEventListener('webviewclosed', function(e) {
  if (e && e.response) {
    try {
      var settings = JSON.parse(decodeURIComponent(e.response));
      console.log('Settings received: ' + JSON.stringify(settings));
      
      // Save RSVP settings
      if (settings.rsvp_wpm !== undefined) {
        var wpm = parseInt(settings.rsvp_wpm) || 300;
        wpm = Math.max(100, Math.min(800, wpm));
        localStorage.setItem('rsvp_wpm', String(wpm));
      }
      if (settings.rsvp_words_per_chunk !== undefined) {
        var words = parseInt(settings.rsvp_words_per_chunk) || 1;
        words = Math.max(1, Math.min(3, words));
        localStorage.setItem('rsvp_words_per_chunk', String(words));
      }
      if (settings.rsvp_pause_on_punctuation !== undefined) {
        localStorage.setItem('rsvp_pause_on_punctuation', settings.rsvp_pause_on_punctuation ? 'true' : 'false');
      }
      if (settings.rsvp_skip_words !== undefined) {
        var skip = parseInt(settings.rsvp_skip_words) || 5;
        skip = Math.max(1, Math.min(20, skip));
        localStorage.setItem('rsvp_skip_words', String(skip));
      }
      if (settings.rsvp_show_progress !== undefined) {
        localStorage.setItem('rsvp_show_progress', settings.rsvp_show_progress ? 'true' : 'false');
      }
      
      // Send updated settings to watch
      sendReadyStatus();
    } catch (err) {
      console.log('Error parsing settings: ' + err);
    }
  }
});

function getConfigPageHtml(wpm, wordsPerChunk, pauseOnPunctuation, skipWords, showProgress) {
  return '<!DOCTYPE html><html><head>' +
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>NT Reader Settings</title>' +
    '<style>' +
    '* { box-sizing: border-box; }' +
    'body { background: #1a1a2e; color: #e5e5e5; font-family: -apple-system, sans-serif; padding: 20px; max-width: 500px; margin: 0 auto; }' +
    'h1 { color: #fff; font-size: 24px; margin-bottom: 8px; }' +
    '.subtitle { color: #888; font-size: 14px; margin-bottom: 24px; }' +
    '.section { background: #16213e; border-radius: 12px; padding: 16px; margin-bottom: 16px; }' +
    'h2 { color: #fff; font-size: 16px; margin: 0 0 12px 0; }' +
    '.input-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }' +
    '.input-label { color: #ccc; font-size: 14px; }' +
    '.number-input { width: 80px; padding: 8px; border-radius: 6px; border: 1px solid #333; background: #0f0f23; color: #fff; text-align: center; }' +
    '.toggle-row { display: flex; justify-content: space-between; align-items: center; padding: 8px 0; }' +
    '.toggle-switch { position: relative; width: 44px; height: 24px; }' +
    '.toggle-switch input { opacity: 0; width: 0; height: 0; }' +
    '.toggle-slider { position: absolute; cursor: pointer; top: 0; left: 0; right: 0; bottom: 0; background: #333; transition: 0.2s; border-radius: 24px; }' +
    '.toggle-slider:before { position: absolute; content: ""; height: 18px; width: 18px; left: 3px; bottom: 3px; background: #888; transition: 0.2s; border-radius: 50%; }' +
    '.toggle-switch input:checked + .toggle-slider { background: #4a9eff; }' +
    '.toggle-switch input:checked + .toggle-slider:before { transform: translateX(20px); background: #fff; }' +
    'button { width: 100%; padding: 14px; border-radius: 8px; font-size: 16px; font-weight: 600; cursor: pointer; border: none; margin-top: 16px; }' +
    '#save { background: #4a9eff; color: #fff; }' +
    '#save:active { background: #3a8eef; }' +
    '</style>' +
    '</head><body>' +
    '<h1>NT Reader</h1>' +
    '<p class="subtitle">New Testament RSVP Reader</p>' +
    '<div class="section">' +
    '<h2>RSVP Settings</h2>' +
    '<div class="input-row">' +
    '<span class="input-label">Words per minute</span>' +
    '<input type="number" class="number-input" id="wpm" min="100" max="800" value="' + wpm + '">' +
    '</div>' +
    '<div class="input-row">' +
    '<span class="input-label">Words per chunk</span>' +
    '<input type="number" class="number-input" id="words-per-chunk" min="1" max="3" value="' + wordsPerChunk + '">' +
    '</div>' +
    '<div class="input-row">' +
    '<span class="input-label">Skip words (UP/DOWN)</span>' +
    '<input type="number" class="number-input" id="skip-words" min="1" max="20" value="' + skipWords + '">' +
    '</div>' +
    '<div class="toggle-row">' +
    '<span class="input-label">Pause on punctuation</span>' +
    '<label class="toggle-switch"><input type="checkbox" id="pause-punctuation"' + (pauseOnPunctuation ? ' checked' : '') + '><span class="toggle-slider"></span></label>' +
    '</div>' +
    '<div class="toggle-row">' +
    '<span class="input-label">Show progress</span>' +
    '<label class="toggle-switch"><input type="checkbox" id="show-progress"' + (showProgress ? ' checked' : '') + '><span class="toggle-slider"></span></label>' +
    '</div>' +
    '</div>' +
    '<button id="save">Save Settings</button>' +
    '<script>' +
    'var returnTo = (function(){ var m = location.search.match(/[?&]return_to=([^&]+)/); return m ? decodeURIComponent(m[1]) : "pebblejs://close#"; })();' +
    'document.getElementById("save").addEventListener("click", function() {' +
    '  var s = {' +
    '    rsvp_wpm: parseInt(document.getElementById("wpm").value) || 300,' +
    '    rsvp_words_per_chunk: parseInt(document.getElementById("words-per-chunk").value) || 1,' +
    '    rsvp_pause_on_punctuation: document.getElementById("pause-punctuation").checked,' +
    '    rsvp_skip_words: parseInt(document.getElementById("skip-words").value) || 5,' +
    '    rsvp_show_progress: document.getElementById("show-progress").checked' +
    '  };' +
    '  document.location = returnTo + encodeURIComponent(JSON.stringify(s));' +
    '});' +
    '</script>' +
    '</body></html>';
}
