#include "books_menu.h"
#include "chapter_menu.h"
#include "reader_window.h"

// Number of NT books + 1 for Daily Gospel
#define MENU_NUM_ROWS 28

// Book data: name, chapter count
typedef struct {
  const char *name;
  uint8_t chapters;
} BookInfo;

// NT books in order (index 0 = Matthew, etc.)
static const BookInfo s_nt_books[] = {
  {"Matthew", 28},
  {"Mark", 16},
  {"Luke", 24},
  {"John", 21},
  {"Acts", 28},
  {"Romans", 16},
  {"1 Corinthians", 16},
  {"2 Corinthians", 13},
  {"Galatians", 6},
  {"Ephesians", 6},
  {"Philippians", 4},
  {"Colossians", 4},
  {"1 Thessalonians", 5},
  {"2 Thessalonians", 3},
  {"1 Timothy", 6},
  {"2 Timothy", 4},
  {"Titus", 3},
  {"Philemon", 1},
  {"Hebrews", 13},
  {"James", 5},
  {"1 Peter", 5},
  {"2 Peter", 3},
  {"1 John", 5},
  {"2 John", 1},
  {"3 John", 1},
  {"Jude", 1},
  {"Revelation", 22}
};

#define NUM_NT_BOOKS (sizeof(s_nt_books) / sizeof(s_nt_books[0]))

static Window *s_window;
static MenuLayer *s_menu_layer;
static StatusBarLayer *s_status_bar;

// MenuLayer callbacks
static uint16_t menu_get_num_rows_callback(MenuLayer *menu_layer, uint16_t section_index, void *data) {
  return MENU_NUM_ROWS;
}

static void menu_draw_row_callback(GContext *ctx, const Layer *cell_layer, MenuIndex *cell_index, void *data) {
  if (cell_index->row == 0) {
    // Daily Gospel entry
    menu_cell_basic_draw(ctx, cell_layer, "Daily Gospel", "Today's reading", NULL);
  } else {
    // NT book entry (row - 1 = book index)
    int book_index = cell_index->row - 1;
    if (book_index < (int)NUM_NT_BOOKS) {
      char subtitle[16];
      snprintf(subtitle, sizeof(subtitle), "%d chapters", s_nt_books[book_index].chapters);
      menu_cell_basic_draw(ctx, cell_layer, s_nt_books[book_index].name, subtitle, NULL);
    }
  }
}

static void menu_select_callback(MenuLayer *menu_layer, MenuIndex *cell_index, void *data) {
  if (cell_index->row == 0) {
    // Daily Gospel - request it from the phone
    reader_window_show_daily_gospel();
  } else {
    // NT book selected
    int book_index = cell_index->row - 1;
    if (book_index < (int)NUM_NT_BOOKS) {
      // If book has only 1 chapter, go directly to reader
      if (s_nt_books[book_index].chapters == 1) {
        reader_window_show_passage(book_index, 1, 0, 0);
      } else {
        // Show chapter selection menu
        chapter_menu_show(book_index, s_nt_books[book_index].name, s_nt_books[book_index].chapters);
      }
    }
  }
}

static int16_t menu_get_cell_height_callback(MenuLayer *menu_layer, MenuIndex *cell_index, void *data) {
  return PBL_IF_ROUND_ELSE(
    menu_layer_is_index_selected(menu_layer, cell_index) ? MENU_CELL_ROUND_FOCUSED_TALL_CELL_HEIGHT : MENU_CELL_ROUND_UNFOCUSED_SHORT_CELL_HEIGHT,
    44
  );
}

static void window_load(Window *window) {
  Layer *window_layer = window_get_root_layer(window);
  GRect bounds = layer_get_bounds(window_layer);

  // Create status bar
  s_status_bar = status_bar_layer_create();
  status_bar_layer_set_colors(s_status_bar, GColorBlack, GColorWhite);
  layer_add_child(window_layer, status_bar_layer_get_layer(s_status_bar));

  // Calculate menu bounds (below status bar)
  int status_bar_height = STATUS_BAR_LAYER_HEIGHT;
  GRect menu_bounds = GRect(0, status_bar_height, bounds.size.w, bounds.size.h - status_bar_height);

  // Create menu layer
  s_menu_layer = menu_layer_create(menu_bounds);
  menu_layer_set_callbacks(s_menu_layer, NULL, (MenuLayerCallbacks) {
    .get_num_rows = menu_get_num_rows_callback,
    .draw_row = menu_draw_row_callback,
    .select_click = menu_select_callback,
    .get_cell_height = menu_get_cell_height_callback,
  });
  menu_layer_set_click_config_onto_window(s_menu_layer, window);
  
  // Dark theme colors
  menu_layer_set_normal_colors(s_menu_layer, GColorBlack, GColorWhite);
  menu_layer_set_highlight_colors(s_menu_layer, PBL_IF_COLOR_ELSE(GColorDarkGray, GColorWhite), PBL_IF_COLOR_ELSE(GColorWhite, GColorBlack));
  
  layer_add_child(window_layer, menu_layer_get_layer(s_menu_layer));
}

static void window_unload(Window *window) {
  if (s_menu_layer) {
    menu_layer_destroy(s_menu_layer);
    s_menu_layer = NULL;
  }
  if (s_status_bar) {
    status_bar_layer_destroy(s_status_bar);
    s_status_bar = NULL;
  }
}

Window* books_menu_create(void) {
  s_window = window_create();
  window_set_background_color(s_window, GColorBlack);
  window_set_window_handlers(s_window, (WindowHandlers) {
    .load = window_load,
    .unload = window_unload,
  });
  return s_window;
}

void books_menu_destroy(Window *window) {
  if (window) {
    window_destroy(window);
  }
}

// Accessor functions for book info (used by other modules)
const char* books_menu_get_book_name(int book_id) {
  if (book_id >= 0 && book_id < (int)NUM_NT_BOOKS) {
    return s_nt_books[book_id].name;
  }
  return "Unknown";
}

int books_menu_get_chapter_count(int book_id) {
  if (book_id >= 0 && book_id < (int)NUM_NT_BOOKS) {
    return s_nt_books[book_id].chapters;
  }
  return 0;
}
