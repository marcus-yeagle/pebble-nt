#pragma once
#include <pebble.h>

/**
 * Reader Window - RSVP passage display
 *
 * Displays Bible passages using RSVP (Rapid Serial Visual Presentation).
 * Handles segment-by-segment navigation for longer passages.
 *
 * Controls:
 * - SELECT: pause/resume
 * - UP: skip backward / previous segment
 * - DOWN: skip forward / next segment
 * - BACK: exit reader
 */

/**
 * Show a specific passage in the reader.
 * @param book_id Book index (0-26)
 * @param chapter Chapter number (1-based)
 * @param start_verse Starting verse (0 = full chapter)
 * @param end_verse Ending verse (0 = to end)
 */
void reader_window_show_passage(int book_id, int chapter, int start_verse, int end_verse);

/**
 * Show today's daily Gospel reading.
 * Fetches the reference from USCCB and displays the Douay-Rheims text.
 */
void reader_window_show_daily_gospel(void);

/**
 * Handle incoming AppMessage responses from phone.
 * @param iterator Dictionary iterator with message data
 */
void reader_window_handle_inbox(DictionaryIterator *iterator);

// RSVP configuration setters (called from main when settings received)
void reader_window_set_rsvp_wpm(uint16_t wpm);
void reader_window_set_rsvp_words_per_chunk(uint8_t words);
void reader_window_set_rsvp_pause_on_punctuation(bool pause);
void reader_window_set_rsvp_skip_words(uint8_t skip);
void reader_window_set_rsvp_show_progress(bool show);
