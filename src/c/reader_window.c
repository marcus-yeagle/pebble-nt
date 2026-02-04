#include "reader_window.h"
#include "rsvp_reader.h"

// Request kinds (must match phone-side)
#define REQ_KIND_PASSAGE 1
#define REQ_KIND_DAILY_GOSPEL 2

// Message buffer size constraints
#ifdef PBL_PLATFORM_APLITE
  #define MAX_TITLE_LEN 48
  #define MAX_TEXT_LEN 380
#else
  #define MAX_TITLE_LEN 64
  #define MAX_TEXT_LEN 512
#endif

// Reader state
static Window *s_window;
static StatusBarLayer *s_status_bar;
static TextLayer *s_title_layer;
static TextLayer *s_loading_layer;
static TextLayer *s_error_layer;
static RSVPReader *s_rsvp_reader;

// Current passage context
static int s_current_book_id;
static int s_current_chapter;
static int s_current_start_verse;
static int s_current_end_verse;
static int s_current_segment;
static int s_total_segments;
static bool s_is_daily_gospel;
static bool s_waiting_for_response;
static bool s_rsvp_active;

// Passage text buffer
static char s_title_buffer[MAX_TITLE_LEN];
static char s_text_buffer[MAX_TEXT_LEN];

// RSVP configuration (defaults)
static RSVPConfig s_rsvp_config = {
  .enabled = true,
  .wpm = 300,
  .words_per_chunk = 1,
  .pause_on_punctuation = true,
  .skip_words = 5,
  .show_progress = true
};

// Forward declarations
static void send_passage_request(void);
static void send_daily_gospel_request(void);
static void show_loading(void);
static void show_error(const char *message);
static void start_rsvp(void);
static void stop_rsvp(void);
static void request_next_segment(void);
static void request_prev_segment(void);

// Click handlers
static void up_click_handler(ClickRecognizerRef recognizer, void *context) {
  if (s_rsvp_active && s_rsvp_reader) {
    if (rsvp_reader_is_paused(s_rsvp_reader)) {
      // When paused at start, go to previous segment
      if (s_current_segment > 0) {
        request_prev_segment();
      } else {
        // Just skip back within current segment
        rsvp_reader_skip_back(s_rsvp_reader);
      }
    } else {
      // While playing, skip back
      rsvp_reader_skip_back(s_rsvp_reader);
    }
  }
}

static void down_click_handler(ClickRecognizerRef recognizer, void *context) {
  if (s_rsvp_active && s_rsvp_reader) {
    if (rsvp_reader_is_finished(s_rsvp_reader)) {
      // When finished, go to next segment if available
      if (s_current_segment < s_total_segments - 1) {
        request_next_segment();
      }
    } else if (rsvp_reader_is_paused(s_rsvp_reader)) {
      // When paused, skip forward
      rsvp_reader_skip_forward(s_rsvp_reader);
    } else {
      // While playing, skip forward
      rsvp_reader_skip_forward(s_rsvp_reader);
    }
  }
}

static void select_click_handler(ClickRecognizerRef recognizer, void *context) {
  if (s_rsvp_active && s_rsvp_reader) {
    rsvp_reader_toggle_pause(s_rsvp_reader);
  }
}

static void back_click_handler(ClickRecognizerRef recognizer, void *context) {
  stop_rsvp();
  window_stack_pop(true);
}

static void click_config_provider(void *context) {
  window_single_repeating_click_subscribe(BUTTON_ID_UP, 100, up_click_handler);
  window_single_repeating_click_subscribe(BUTTON_ID_DOWN, 100, down_click_handler);
  window_single_click_subscribe(BUTTON_ID_SELECT, select_click_handler);
  window_single_click_subscribe(BUTTON_ID_BACK, back_click_handler);
}

static void window_load(Window *window) {
  Layer *window_layer = window_get_root_layer(window);
  GRect bounds = layer_get_bounds(window_layer);

  // Create status bar
  s_status_bar = status_bar_layer_create();
  status_bar_layer_set_colors(s_status_bar, GColorBlack, GColorWhite);
  layer_add_child(window_layer, status_bar_layer_get_layer(s_status_bar));

  int status_bar_height = STATUS_BAR_LAYER_HEIGHT;
  
  // Create title layer
  int title_height = 20;
  s_title_layer = text_layer_create(GRect(4, status_bar_height, bounds.size.w - 8, title_height));
  text_layer_set_font(s_title_layer, fonts_get_system_font(FONT_KEY_GOTHIC_14_BOLD));
  text_layer_set_text_alignment(s_title_layer, GTextAlignmentCenter);
  text_layer_set_text_color(s_title_layer, PBL_IF_COLOR_ELSE(GColorLightGray, GColorWhite));
  text_layer_set_background_color(s_title_layer, GColorClear);
  text_layer_set_overflow_mode(s_title_layer, GTextOverflowModeTrailingEllipsis);
  layer_add_child(window_layer, text_layer_get_layer(s_title_layer));

  // Create loading layer (centered)
  int content_top = status_bar_height + title_height;
  int content_height = bounds.size.h - content_top;
  s_loading_layer = text_layer_create(GRect(0, content_top + content_height/2 - 20, bounds.size.w, 40));
  text_layer_set_text(s_loading_layer, "Loading...");
  text_layer_set_font(s_loading_layer, fonts_get_system_font(FONT_KEY_GOTHIC_24_BOLD));
  text_layer_set_text_alignment(s_loading_layer, GTextAlignmentCenter);
  text_layer_set_text_color(s_loading_layer, GColorWhite);
  text_layer_set_background_color(s_loading_layer, GColorClear);
  layer_add_child(window_layer, text_layer_get_layer(s_loading_layer));

  // Create error layer (hidden initially)
  s_error_layer = text_layer_create(GRect(10, content_top + 10, bounds.size.w - 20, content_height - 20));
  text_layer_set_font(s_error_layer, fonts_get_system_font(FONT_KEY_GOTHIC_18));
  text_layer_set_text_alignment(s_error_layer, GTextAlignmentCenter);
  text_layer_set_text_color(s_error_layer, PBL_IF_COLOR_ELSE(GColorRed, GColorWhite));
  text_layer_set_background_color(s_error_layer, GColorClear);
  text_layer_set_overflow_mode(s_error_layer, GTextOverflowModeWordWrap);
  layer_set_hidden(text_layer_get_layer(s_error_layer), true);
  layer_add_child(window_layer, text_layer_get_layer(s_error_layer));

  // Set click config
  window_set_click_config_provider(window, click_config_provider);

  // Start loading the passage
  show_loading();
  
  if (s_is_daily_gospel) {
    send_daily_gospel_request();
  } else {
    send_passage_request();
  }
}

static void window_unload(Window *window) {
  stop_rsvp();
  
  if (s_error_layer) {
    text_layer_destroy(s_error_layer);
    s_error_layer = NULL;
  }
  if (s_loading_layer) {
    text_layer_destroy(s_loading_layer);
    s_loading_layer = NULL;
  }
  if (s_title_layer) {
    text_layer_destroy(s_title_layer);
    s_title_layer = NULL;
  }
  if (s_status_bar) {
    status_bar_layer_destroy(s_status_bar);
    s_status_bar = NULL;
  }
  if (s_window) {
    window_destroy(s_window);
    s_window = NULL;
  }
}

static void show_loading(void) {
  layer_set_hidden(text_layer_get_layer(s_loading_layer), false);
  layer_set_hidden(text_layer_get_layer(s_error_layer), true);
}

static void show_error(const char *message) {
  layer_set_hidden(text_layer_get_layer(s_loading_layer), true);
  layer_set_hidden(text_layer_get_layer(s_error_layer), false);
  text_layer_set_text(s_error_layer, message);
}

static void send_passage_request(void) {
  s_waiting_for_response = true;
  
  DictionaryIterator *iter;
  AppMessageResult result = app_message_outbox_begin(&iter);
  
  if (result == APP_MSG_OK) {
    dict_write_int32(iter, MESSAGE_KEY_REQ_KIND, REQ_KIND_PASSAGE);
    dict_write_int32(iter, MESSAGE_KEY_REQ_BOOK_ID, s_current_book_id);
    dict_write_int32(iter, MESSAGE_KEY_REQ_CHAPTER, s_current_chapter);
    dict_write_int32(iter, MESSAGE_KEY_REQ_START_VERSE, s_current_start_verse);
    dict_write_int32(iter, MESSAGE_KEY_REQ_END_VERSE, s_current_end_verse);
    dict_write_int32(iter, MESSAGE_KEY_REQ_SEGMENT, s_current_segment);
    
    result = app_message_outbox_send();
    if (result != APP_MSG_OK) {
      APP_LOG(APP_LOG_LEVEL_ERROR, "Failed to send passage request: %d", (int)result);
      show_error("Failed to send request");
      s_waiting_for_response = false;
    } else {
      APP_LOG(APP_LOG_LEVEL_DEBUG, "Sent passage request: book=%d ch=%d seg=%d", 
              s_current_book_id, s_current_chapter, s_current_segment);
    }
  } else {
    APP_LOG(APP_LOG_LEVEL_ERROR, "Failed to begin outbox: %d", (int)result);
    show_error("Communication error");
    s_waiting_for_response = false;
  }
}

static void send_daily_gospel_request(void) {
  s_waiting_for_response = true;
  
  DictionaryIterator *iter;
  AppMessageResult result = app_message_outbox_begin(&iter);
  
  if (result == APP_MSG_OK) {
    dict_write_int32(iter, MESSAGE_KEY_REQ_KIND, REQ_KIND_DAILY_GOSPEL);
    dict_write_int32(iter, MESSAGE_KEY_REQ_SEGMENT, s_current_segment);
    
    result = app_message_outbox_send();
    if (result != APP_MSG_OK) {
      APP_LOG(APP_LOG_LEVEL_ERROR, "Failed to send daily gospel request: %d", (int)result);
      show_error("Failed to send request");
      s_waiting_for_response = false;
    } else {
      APP_LOG(APP_LOG_LEVEL_DEBUG, "Sent daily gospel request: seg=%d", s_current_segment);
    }
  } else {
    APP_LOG(APP_LOG_LEVEL_ERROR, "Failed to begin outbox: %d", (int)result);
    show_error("Communication error");
    s_waiting_for_response = false;
  }
}

static void request_next_segment(void) {
  if (s_current_segment < s_total_segments - 1) {
    stop_rsvp();
    s_current_segment++;
    show_loading();
    if (s_is_daily_gospel) {
      send_daily_gospel_request();
    } else {
      send_passage_request();
    }
  }
}

static void request_prev_segment(void) {
  if (s_current_segment > 0) {
    stop_rsvp();
    s_current_segment--;
    show_loading();
    if (s_is_daily_gospel) {
      send_daily_gospel_request();
    } else {
      send_passage_request();
    }
  }
}

static void start_rsvp(void) {
  if (s_rsvp_reader) {
    stop_rsvp();
  }
  
  if (strlen(s_text_buffer) == 0) {
    show_error("No text to display");
    return;
  }
  
  // Hide loading/error layers
  layer_set_hidden(text_layer_get_layer(s_loading_layer), true);
  layer_set_hidden(text_layer_get_layer(s_error_layer), true);
  
  // Update title with segment info if multi-segment
  if (s_total_segments > 1) {
    static char title_with_seg[MAX_TITLE_LEN + 16];
    snprintf(title_with_seg, sizeof(title_with_seg), "%s (%d/%d)", 
             s_title_buffer, s_current_segment + 1, s_total_segments);
    text_layer_set_text(s_title_layer, title_with_seg);
  } else {
    text_layer_set_text(s_title_layer, s_title_buffer);
  }
  
  // Calculate RSVP area (below status bar and title)
  Layer *window_layer = window_get_root_layer(s_window);
  GRect bounds = layer_get_bounds(window_layer);
  int rsvp_top = STATUS_BAR_LAYER_HEIGHT + 20;
  int rsvp_height = bounds.size.h - rsvp_top;
  
  // Create RSVP reader
  s_rsvp_reader = rsvp_reader_create(bounds.size.w, rsvp_height, s_text_buffer, &s_rsvp_config);
  
  if (s_rsvp_reader) {
    Layer *rsvp_layer = rsvp_reader_get_layer(s_rsvp_reader);
    GRect rsvp_frame = layer_get_frame(rsvp_layer);
    rsvp_frame.origin.y = rsvp_top;
    layer_set_frame(rsvp_layer, rsvp_frame);
    layer_add_child(window_layer, rsvp_layer);
    s_rsvp_active = true;
    APP_LOG(APP_LOG_LEVEL_DEBUG, "RSVP reader started");
  } else {
    show_error("Failed to start reader");
    APP_LOG(APP_LOG_LEVEL_ERROR, "Failed to create RSVP reader");
  }
}

static void stop_rsvp(void) {
  if (s_rsvp_reader) {
    layer_remove_from_parent(rsvp_reader_get_layer(s_rsvp_reader));
    rsvp_reader_destroy(s_rsvp_reader);
    s_rsvp_reader = NULL;
  }
  s_rsvp_active = false;
}

// Public API implementations

void reader_window_show_passage(int book_id, int chapter, int start_verse, int end_verse) {
  s_current_book_id = book_id;
  s_current_chapter = chapter;
  s_current_start_verse = start_verse;
  s_current_end_verse = end_verse;
  s_current_segment = 0;
  s_total_segments = 1;
  s_is_daily_gospel = false;
  s_waiting_for_response = false;
  s_rsvp_active = false;
  s_title_buffer[0] = '\0';
  s_text_buffer[0] = '\0';
  
  s_window = window_create();
  window_set_background_color(s_window, GColorBlack);
  window_set_window_handlers(s_window, (WindowHandlers) {
    .load = window_load,
    .unload = window_unload,
  });
  
  window_stack_push(s_window, true);
}

void reader_window_show_daily_gospel(void) {
  s_current_book_id = -1;
  s_current_chapter = 0;
  s_current_start_verse = 0;
  s_current_end_verse = 0;
  s_current_segment = 0;
  s_total_segments = 1;
  s_is_daily_gospel = true;
  s_waiting_for_response = false;
  s_rsvp_active = false;
  snprintf(s_title_buffer, sizeof(s_title_buffer), "Daily Gospel");
  s_text_buffer[0] = '\0';
  
  s_window = window_create();
  window_set_background_color(s_window, GColorBlack);
  window_set_window_handlers(s_window, (WindowHandlers) {
    .load = window_load,
    .unload = window_unload,
  });
  
  window_stack_push(s_window, true);
}

void reader_window_handle_inbox(DictionaryIterator *iterator) {
  // Only process if we're waiting for a response
  if (!s_waiting_for_response || !s_window) {
    return;
  }
  
  // Check for error
  Tuple *error_tuple = dict_find(iterator, MESSAGE_KEY_RESP_ERROR);
  if (error_tuple && error_tuple->value->cstring && strlen(error_tuple->value->cstring) > 0) {
    show_error(error_tuple->value->cstring);
    s_waiting_for_response = false;
    return;
  }
  
  // Check for OK response
  Tuple *ok_tuple = dict_find(iterator, MESSAGE_KEY_RESP_OK);
  if (!ok_tuple || ok_tuple->value->int32 != 1) {
    // Not a passage response we're looking for
    return;
  }
  
  s_waiting_for_response = false;
  
  // Extract title
  Tuple *title_tuple = dict_find(iterator, MESSAGE_KEY_RESP_TITLE);
  if (title_tuple && title_tuple->value->cstring) {
    strncpy(s_title_buffer, title_tuple->value->cstring, sizeof(s_title_buffer) - 1);
    s_title_buffer[sizeof(s_title_buffer) - 1] = '\0';
  }
  
  // Extract text
  Tuple *text_tuple = dict_find(iterator, MESSAGE_KEY_RESP_TEXT);
  if (text_tuple && text_tuple->value->cstring) {
    strncpy(s_text_buffer, text_tuple->value->cstring, sizeof(s_text_buffer) - 1);
    s_text_buffer[sizeof(s_text_buffer) - 1] = '\0';
  }
  
  // Extract segment info
  Tuple *seg_index_tuple = dict_find(iterator, MESSAGE_KEY_RESP_SEGMENT_INDEX);
  if (seg_index_tuple) {
    s_current_segment = seg_index_tuple->value->int32;
  }
  
  Tuple *seg_total_tuple = dict_find(iterator, MESSAGE_KEY_RESP_SEGMENTS_TOTAL);
  if (seg_total_tuple) {
    s_total_segments = seg_total_tuple->value->int32;
    if (s_total_segments < 1) s_total_segments = 1;
  }
  
  // Update passage context from response
  Tuple *book_tuple = dict_find(iterator, MESSAGE_KEY_RESP_BOOK_ID);
  if (book_tuple) {
    s_current_book_id = book_tuple->value->int32;
  }
  
  Tuple *chapter_tuple = dict_find(iterator, MESSAGE_KEY_RESP_CHAPTER);
  if (chapter_tuple) {
    s_current_chapter = chapter_tuple->value->int32;
  }
  
  APP_LOG(APP_LOG_LEVEL_DEBUG, "Received passage: title='%s' text_len=%d seg=%d/%d",
          s_title_buffer, (int)strlen(s_text_buffer), s_current_segment + 1, s_total_segments);
  
  // Start RSVP display
  start_rsvp();
}

// RSVP configuration setters
void reader_window_set_rsvp_wpm(uint16_t wpm) {
  s_rsvp_config.wpm = wpm;
}

void reader_window_set_rsvp_words_per_chunk(uint8_t words) {
  s_rsvp_config.words_per_chunk = words;
}

void reader_window_set_rsvp_pause_on_punctuation(bool pause) {
  s_rsvp_config.pause_on_punctuation = pause;
}

void reader_window_set_rsvp_skip_words(uint8_t skip) {
  s_rsvp_config.skip_words = skip;
}

void reader_window_set_rsvp_show_progress(bool show) {
  s_rsvp_config.show_progress = show;
}
