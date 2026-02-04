#!/usr/bin/env node
/**
 * Test script for punctuation-aware text segmentation
 * 
 * Run with: node tests/test-segmentation.js
 * 
 * This file duplicates the segmentation logic from src/pkjs/index.js
 * for isolated testing without the Pebble SDK environment.
 */

// ============================================================================
// Constants (must match src/pkjs/index.js)
// ============================================================================

var MAX_CHUNK_CHARS = 350;
var MAX_CHUNK_WORDS = 100;

var BREAK_HARD = 3;
var BREAK_MEDIUM = 2;
var BREAK_SOFT = 1;
var BREAK_NONE = 0;

var MIN_FILL_RATIO = 0.5;

var KNOWN_ABBREVIATIONS = [
  'Mr.', 'Mrs.', 'Ms.', 'Dr.', 'St.', 'Fr.', 'Rev.', 'Msgr.',
  'Mt.', 'Mk.', 'Lk.', 'Jn.', 'Rom.', 'Cor.', 'Gal.', 'Eph.',
  'Phil.', 'Col.', 'Thess.', 'Tim.', 'Heb.', 'Jas.', 'Pet.',
  'R.', 'V.', 'cf.', 'etc.', 'i.e.', 'e.g.', 'vs.', 'v.',
  'ch.', 'no.', 'No.', 'vol.', 'Vol.', 'p.', 'pp.'
];

var TRAILING_CLOSERS = /["\"\'\'\)\]\}]+$/;

// ============================================================================
// Helper functions (copied from src/pkjs/index.js)
// ============================================================================

function stripTrailingClosers(word) {
  return word.replace(TRAILING_CLOSERS, '');
}

function isAbbreviation(word) {
  var stripped = stripTrailingClosers(word);
  for (var i = 0; i < KNOWN_ABBREVIATIONS.length; i++) {
    if (stripped === KNOWN_ABBREVIATIONS[i]) {
      return true;
    }
    if (stripped.toLowerCase() === KNOWN_ABBREVIATIONS[i].toLowerCase()) {
      return true;
    }
  }
  return false;
}

function classifyBreak(word) {
  if (!word || word.length === 0) {
    return BREAK_NONE;
  }
  var stripped = stripTrailingClosers(word);
  if (stripped.length === 0) {
    return BREAK_NONE;
  }
  var lastChar = stripped.charAt(stripped.length - 1);
  if (lastChar === '.' || lastChar === '?' || lastChar === '!' || lastChar === '…') {
    if (lastChar === '.' && isAbbreviation(word)) {
      return BREAK_NONE;
    }
    return BREAK_HARD;
  }
  if (lastChar === ';' || lastChar === ':') {
    return BREAK_MEDIUM;
  }
  if (lastChar === ',') {
    return BREAK_SOFT;
  }
  return BREAK_NONE;
}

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
    var candidateWords = [];
    var candidateLength = 0;
    var idx = startIdx;
    while (idx < words.length) {
      var word = words[idx];
      var wordLen = word.length + (candidateWords.length > 0 ? 1 : 0);
      if (candidateWords.length >= MAX_CHUNK_WORDS ||
          (candidateLength + wordLen > MAX_CHUNK_CHARS && candidateWords.length > 0)) {
        break;
      }
      candidateWords.push(word);
      candidateLength += wordLen;
      idx++;
    }
    if (idx >= words.length) {
      segments.push(candidateWords.join(' '));
      break;
    }
    var bestCutIdx = -1;
    var bestPriority = BREAK_NONE;
    var minChars = Math.floor(MAX_CHUNK_CHARS * MIN_FILL_RATIO);
    var minWords = Math.floor(MAX_CHUNK_WORDS * MIN_FILL_RATIO);
    var prefixLen = 0;
    for (var i = 0; i < candidateWords.length; i++) {
      prefixLen += candidateWords[i].length + (i > 0 ? 1 : 0);
      var wordCount = i + 1;
      if (prefixLen >= minChars || wordCount >= minWords) {
        var priority = classifyBreak(candidateWords[i]);
        if (priority > bestPriority || (priority === bestPriority && priority > BREAK_NONE)) {
          bestPriority = priority;
          bestCutIdx = i;
        }
      }
    }
    var cutIdx;
    if (bestCutIdx >= 0 && bestPriority > BREAK_NONE) {
      cutIdx = bestCutIdx;
    } else {
      cutIdx = candidateWords.length - 1;
    }
    var segmentWords = candidateWords.slice(0, cutIdx + 1);
    segments.push(segmentWords.join(' '));
    startIdx = startIdx + cutIdx + 1;
  }
  return segments;
}

// ============================================================================
// Test framework
// ============================================================================

var testsPassed = 0;
var testsFailed = 0;

function assert(condition, message) {
  if (condition) {
    testsPassed++;
  } else {
    testsFailed++;
    console.log('  FAIL: ' + message);
  }
}

function assertEqual(actual, expected, message) {
  if (actual === expected) {
    testsPassed++;
  } else {
    testsFailed++;
    console.log('  FAIL: ' + message);
    console.log('    Expected: ' + JSON.stringify(expected));
    console.log('    Actual:   ' + JSON.stringify(actual));
  }
}

function runTest(name, fn) {
  console.log('\n' + name);
  try {
    fn();
  } catch (e) {
    testsFailed++;
    console.log('  ERROR: ' + e.message);
  }
}

// ============================================================================
// Tests
// ============================================================================

runTest('classifyBreak: sentence-ending punctuation', function() {
  assertEqual(classifyBreak('world.'), BREAK_HARD, 'period should be hard break');
  assertEqual(classifyBreak('world?'), BREAK_HARD, 'question mark should be hard break');
  assertEqual(classifyBreak('world!'), BREAK_HARD, 'exclamation should be hard break');
  assertEqual(classifyBreak('world…'), BREAK_HARD, 'ellipsis should be hard break');
});

runTest('classifyBreak: with trailing closers', function() {
  assertEqual(classifyBreak('world."'), BREAK_HARD, 'period + quote should be hard break');
  assertEqual(classifyBreak("world.'"), BREAK_HARD, 'period + single quote should be hard break');
  assertEqual(classifyBreak('world.)'), BREAK_HARD, 'period + paren should be hard break');
  assertEqual(classifyBreak('world?")'), BREAK_HARD, 'question + quote + paren should be hard break');
});

runTest('classifyBreak: clause-ending punctuation', function() {
  assertEqual(classifyBreak('said;'), BREAK_MEDIUM, 'semicolon should be medium break');
  assertEqual(classifyBreak('said:'), BREAK_MEDIUM, 'colon should be medium break');
});

runTest('classifyBreak: comma', function() {
  assertEqual(classifyBreak('however,'), BREAK_SOFT, 'comma should be soft break');
});

runTest('classifyBreak: no punctuation', function() {
  assertEqual(classifyBreak('word'), BREAK_NONE, 'no punctuation should be no break');
  assertEqual(classifyBreak('and'), BREAK_NONE, 'conjunction should be no break');
});

runTest('isAbbreviation: common abbreviations', function() {
  assert(isAbbreviation('St.'), 'St. should be abbreviation');
  assert(isAbbreviation('Dr.'), 'Dr. should be abbreviation');
  assert(isAbbreviation('Mr.'), 'Mr. should be abbreviation');
  assert(isAbbreviation('Fr.'), 'Fr. should be abbreviation');
  assert(isAbbreviation('cf.'), 'cf. should be abbreviation');
  assert(isAbbreviation('R.'), 'R. should be abbreviation');
  assert(isAbbreviation('etc.'), 'etc. should be abbreviation');
});

runTest('isAbbreviation: case insensitive', function() {
  assert(isAbbreviation('ST.'), 'ST. should be abbreviation (uppercase)');
  assert(isAbbreviation('dr.'), 'dr. should be abbreviation (lowercase)');
});

runTest('classifyBreak: abbreviations should not be hard breaks', function() {
  assertEqual(classifyBreak('St.'), BREAK_NONE, 'St. should not be a break');
  assertEqual(classifyBreak('Dr.'), BREAK_NONE, 'Dr. should not be a break');
  assertEqual(classifyBreak('cf.'), BREAK_NONE, 'cf. should not be a break');
});

runTest('segmentText: empty input', function() {
  assertEqual(segmentText('').length, 0, 'empty string should return empty array');
  assertEqual(segmentText(null).length, 0, 'null should return empty array');
});

runTest('segmentText: short text fits in one segment', function() {
  var segments = segmentText('Hello world.');
  assertEqual(segments.length, 1, 'short text should be one segment');
  assertEqual(segments[0], 'Hello world.', 'segment content should match');
});

runTest('segmentText: respects MAX_CHUNK_CHARS limit', function() {
  // Create text that's definitely longer than MAX_CHUNK_CHARS
  var longText = '';
  for (var i = 0; i < 100; i++) {
    longText += 'word' + i + ' ';
  }
  longText = longText.trim();
  
  var segments = segmentText(longText);
  
  for (var i = 0; i < segments.length; i++) {
    assert(segments[i].length <= MAX_CHUNK_CHARS, 
      'segment ' + i + ' should be <= ' + MAX_CHUNK_CHARS + ' chars (actual: ' + segments[i].length + ')');
  }
});

runTest('segmentText: respects MAX_CHUNK_WORDS limit', function() {
  // Create text with many words
  var words = [];
  for (var i = 0; i < 200; i++) {
    words.push('w');  // single char words to avoid hitting char limit first
  }
  var longText = words.join(' ');
  
  var segments = segmentText(longText);
  
  for (var i = 0; i < segments.length; i++) {
    var wordCount = segments[i].split(/\s+/).length;
    assert(wordCount <= MAX_CHUNK_WORDS, 
      'segment ' + i + ' should be <= ' + MAX_CHUNK_WORDS + ' words (actual: ' + wordCount + ')');
  }
});

runTest('segmentText: prefers sentence boundaries', function() {
  // Create text where a sentence ends mid-chunk
  var text = 'This is the first sentence. This is the second sentence that continues for a while. ' +
             'And this is the third sentence. The fourth sentence here. Fifth one too. ' +
             'Sixth sentence. Seventh. Eighth sentence comes next. Ninth one. Tenth. ' +
             'Eleventh sentence. Twelfth. Thirteenth sentence. Fourteenth. Fifteenth. ' +
             'Sixteenth sentence. Seventeenth. Eighteenth. Nineteenth. Twentieth sentence here. ' +
             'Twenty-first. Twenty-second. Twenty-third sentence now. Twenty-fourth. Twenty-fifth.';
  
  var segments = segmentText(text);
  
  // Check that segments end with punctuation when possible
  var endsWithPunctuation = 0;
  for (var i = 0; i < segments.length - 1; i++) { // exclude last segment
    var seg = segments[i];
    var lastChar = seg.charAt(seg.length - 1);
    if (lastChar === '.' || lastChar === '?' || lastChar === '!' || lastChar === ',' || lastChar === ';' || lastChar === ':') {
      endsWithPunctuation++;
    }
  }
  
  assert(endsWithPunctuation > 0, 'at least some segments should end with punctuation');
  console.log('    ' + endsWithPunctuation + '/' + (segments.length - 1) + ' segments end with punctuation');
});

runTest('segmentText: handles abbreviations correctly', function() {
  // Text with St. that shouldn't cause a break right after it
  var text = 'The passage is from St. Matthew chapter five verse one through twelve. ' +
             'It speaks of the Beatitudes which Jesus taught. ' +
             'Dr. Smith wrote extensively about this passage in his commentary. ' +
             'We should read it carefully.';
  
  var segments = segmentText(text);
  
  // Should be one segment since it's short
  assertEqual(segments.length, 1, 'short text with abbreviations should be one segment');
  
  // The text should not be split right after "St." or "Dr."
  for (var i = 0; i < segments.length; i++) {
    assert(!segments[i].endsWith('St.') || i === segments.length - 1, 
      'should not cut right after St. (unless last segment)');
    assert(!segments[i].endsWith('Dr.') || i === segments.length - 1, 
      'should not cut right after Dr. (unless last segment)');
  }
});

runTest('segmentText: handles quoted text', function() {
  var text = 'Jesus said, "Blessed are the poor in spirit." This is profound. ' +
             '"For theirs is the kingdom of heaven." Amazing words indeed.';
  
  var segments = segmentText(text);
  
  // Should handle quotes gracefully
  assert(segments.length >= 1, 'should produce at least one segment');
  
  // Segments should end cleanly
  for (var i = 0; i < segments.length; i++) {
    assert(segments[i].length > 0, 'segment ' + i + ' should not be empty');
  }
});

runTest('segmentText: real biblical text sample', function() {
  // Sample from Matthew 5 (Beatitudes)
  var text = 'And seeing the multitudes, he went up into a mountain, and when he was set down, ' +
             'his disciples came unto him. And opening his mouth, he taught them, saying: ' +
             'Blessed are the poor in spirit: for theirs is the kingdom of heaven. ' +
             'Blessed are the meek: for they shall possess the land. ' +
             'Blessed are they that mourn: for they shall be comforted. ' +
             'Blessed are they that hunger and thirst after justice: for they shall have their fill. ' +
             'Blessed are the merciful: for they shall obtain mercy. ' +
             'Blessed are the clean of heart: for they shall see God. ' +
             'Blessed are the peacemakers: for they shall be called children of God. ' +
             'Blessed are they that suffer persecution for justice sake: for theirs is the kingdom of heaven.';
  
  var segments = segmentText(text);
  
  console.log('    Input: ' + text.length + ' chars, ' + text.split(/\s+/).length + ' words');
  console.log('    Output: ' + segments.length + ' segments');
  
  // Verify all constraints
  for (var i = 0; i < segments.length; i++) {
    var seg = segments[i];
    var wordCount = seg.split(/\s+/).length;
    
    assert(seg.length <= MAX_CHUNK_CHARS, 
      'segment ' + i + ' chars: ' + seg.length + ' <= ' + MAX_CHUNK_CHARS);
    assert(wordCount <= MAX_CHUNK_WORDS, 
      'segment ' + i + ' words: ' + wordCount + ' <= ' + MAX_CHUNK_WORDS);
    
    console.log('    Segment ' + (i+1) + ': ' + seg.length + ' chars, ' + wordCount + ' words');
    console.log('      "' + seg.substring(0, 60) + '..."');
    console.log('      ends with: "...' + seg.substring(seg.length - 30) + '"');
  }
});

// ============================================================================
// Summary
// ============================================================================

console.log('\n' + '='.repeat(60));
console.log('Results: ' + testsPassed + ' passed, ' + testsFailed + ' failed');
console.log('='.repeat(60));

process.exit(testsFailed > 0 ? 1 : 0);
