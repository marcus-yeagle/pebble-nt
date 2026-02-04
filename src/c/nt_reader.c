/**
 * NT Reader - Main Entry Point
 * 
 * A Pebble smartwatch app for reading the New Testament
 * with RSVP (Rapid Serial Visual Presentation) support.
 */

#include <pebble.h>
#include "books_menu.h"
#include "reader_window.h"

static Window *s_main_menu_window;

// Forward declarations
static void inbox_received_callback(DictionaryIterator *iterator, void *context);
static void inbox_dropped_callback(AppMessageResult reason, void *context);
static void outbox_failed_callback(DictionaryIterator *iterator, AppMessageResult reason, void *context);
static void outbox_sent_callback(DictionaryIterator *iterator, void *context);

static void inbox_received_callback(DictionaryIterator *iterator, void *context) {
  // Check for READY_STATUS message
  Tuple *ready_tuple = dict_find(iterator, MESSAGE_KEY_READY_STATUS);
  if (ready_tuple) {
    APP_LOG(APP_LOG_LEVEL_DEBUG, "Received READY_STATUS: %d", (int)ready_tuple->value->int32);
  }

  // Handle RSVP configuration updates
  Tuple *rsvp_tuple;
  
  rsvp_tuple = dict_find(iterator, MESSAGE_KEY_RSVP_WPM);
  if (rsvp_tuple) {
    reader_window_set_rsvp_wpm((uint16_t)rsvp_tuple->value->int32);
  }
  
  rsvp_tuple = dict_find(iterator, MESSAGE_KEY_RSVP_WORDS_PER_CHUNK);
  if (rsvp_tuple) {
    reader_window_set_rsvp_words_per_chunk((uint8_t)rsvp_tuple->value->int32);
  }
  
  rsvp_tuple = dict_find(iterator, MESSAGE_KEY_RSVP_PAUSE_ON_PUNCTUATION);
  if (rsvp_tuple) {
    reader_window_set_rsvp_pause_on_punctuation(rsvp_tuple->value->int32 == 1);
  }
  
  rsvp_tuple = dict_find(iterator, MESSAGE_KEY_RSVP_SKIP_WORDS);
  if (rsvp_tuple) {
    reader_window_set_rsvp_skip_words((uint8_t)rsvp_tuple->value->int32);
  }
  
  rsvp_tuple = dict_find(iterator, MESSAGE_KEY_RSVP_SHOW_PROGRESS);
  if (rsvp_tuple) {
    reader_window_set_rsvp_show_progress(rsvp_tuple->value->int32 == 1);
  }

  // Forward passage responses to reader window
  reader_window_handle_inbox(iterator);
}

static void inbox_dropped_callback(AppMessageResult reason, void *context) {
  APP_LOG(APP_LOG_LEVEL_ERROR, "Message dropped: %d", (int)reason);
}

static void outbox_failed_callback(DictionaryIterator *iterator, AppMessageResult reason, void *context) {
  APP_LOG(APP_LOG_LEVEL_ERROR, "Outbox send failed: %d", (int)reason);
}

static void outbox_sent_callback(DictionaryIterator *iterator, void *context) {
  APP_LOG(APP_LOG_LEVEL_DEBUG, "Outbox send success!");
}

static void prv_init(void) {
  // Initialize AppMessage
  app_message_register_inbox_received(inbox_received_callback);
  app_message_register_inbox_dropped(inbox_dropped_callback);
  app_message_register_outbox_failed(outbox_failed_callback);
  app_message_register_outbox_sent(outbox_sent_callback);

  // Open AppMessage with platform-appropriate buffer sizes
  AppMessageResult open_result = APP_MSG_OK;
  uint32_t inbox_size = 2048;
  uint32_t outbox_size = 512;

#ifdef PBL_PLATFORM_APLITE
  inbox_size = 512;
  outbox_size = 256;
#endif

  open_result = app_message_open(inbox_size, outbox_size);
  APP_LOG(open_result == APP_MSG_OK ? APP_LOG_LEVEL_DEBUG : APP_LOG_LEVEL_ERROR,
          "app_message_open(in=%lu,out=%lu) => %d",
          (unsigned long)inbox_size, (unsigned long)outbox_size, (int)open_result);

#ifdef PBL_PLATFORM_APLITE
  // Retry with smaller size if needed
  if (open_result != APP_MSG_OK) {
    inbox_size = 256;
    outbox_size = 128;
    open_result = app_message_open(inbox_size, outbox_size);
    APP_LOG(open_result == APP_MSG_OK ? APP_LOG_LEVEL_DEBUG : APP_LOG_LEVEL_ERROR,
            "app_message_open(in=%lu,out=%lu) => %d",
            (unsigned long)inbox_size, (unsigned long)outbox_size, (int)open_result);
  }
#endif

  // Show the main books menu
  s_main_menu_window = books_menu_create();
  window_stack_push(s_main_menu_window, true);
}

static void prv_deinit(void) {
  if (s_main_menu_window) {
    books_menu_destroy(s_main_menu_window);
    s_main_menu_window = NULL;
  }
}

int main(void) {
  prv_init();
  app_event_loop();
  prv_deinit();
}
