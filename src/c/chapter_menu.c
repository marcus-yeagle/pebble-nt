#include "chapter_menu.h"
#include "reader_window.h"

static Window *s_window;
static MenuLayer *s_menu_layer;
static StatusBarLayer *s_status_bar;
static TextLayer *s_title_layer;

// Current book context
static int s_book_id;
static const char *s_book_name;
static int s_chapter_count;

// MenuLayer callbacks
static uint16_t menu_get_num_rows_callback(MenuLayer *menu_layer, uint16_t section_index, void *data) {
  return s_chapter_count;
}

static void menu_draw_row_callback(GContext *ctx, const Layer *cell_layer, MenuIndex *cell_index, void *data) {
  char chapter_text[32];
  snprintf(chapter_text, sizeof(chapter_text), "Chapter %d", cell_index->row + 1);
  menu_cell_basic_draw(ctx, cell_layer, chapter_text, NULL, NULL);
}

static void menu_select_callback(MenuLayer *menu_layer, MenuIndex *cell_index, void *data) {
  int chapter = cell_index->row + 1;  // Chapters are 1-indexed
  reader_window_show_passage(s_book_id, chapter, 0, 0);
}

static int16_t menu_get_cell_height_callback(MenuLayer *menu_layer, MenuIndex *cell_index, void *data) {
  return PBL_IF_ROUND_ELSE(
    menu_layer_is_index_selected(menu_layer, cell_index) ? MENU_CELL_ROUND_FOCUSED_SHORT_CELL_HEIGHT : MENU_CELL_ROUND_UNFOCUSED_TALL_CELL_HEIGHT,
    36
  );
}

static void window_load(Window *window) {
  Layer *window_layer = window_get_root_layer(window);
  GRect bounds = layer_get_bounds(window_layer);

  // Create status bar
  s_status_bar = status_bar_layer_create();
  status_bar_layer_set_colors(s_status_bar, GColorBlack, GColorWhite);
  layer_add_child(window_layer, status_bar_layer_get_layer(s_status_bar));

  int status_bar_height = STATUS_BAR_LAYER_HEIGHT;
  
  // Create title layer showing book name
  int title_height = 24;
  s_title_layer = text_layer_create(GRect(0, status_bar_height, bounds.size.w, title_height));
  text_layer_set_text(s_title_layer, s_book_name);
  text_layer_set_font(s_title_layer, fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD));
  text_layer_set_text_alignment(s_title_layer, GTextAlignmentCenter);
  text_layer_set_text_color(s_title_layer, GColorWhite);
  text_layer_set_background_color(s_title_layer, PBL_IF_COLOR_ELSE(GColorDarkGray, GColorBlack));
  layer_add_child(window_layer, text_layer_get_layer(s_title_layer));

  // Calculate menu bounds (below status bar and title)
  int menu_top = status_bar_height + title_height;
  GRect menu_bounds = GRect(0, menu_top, bounds.size.w, bounds.size.h - menu_top);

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
  if (s_title_layer) {
    text_layer_destroy(s_title_layer);
    s_title_layer = NULL;
  }
  if (s_status_bar) {
    status_bar_layer_destroy(s_status_bar);
    s_status_bar = NULL;
  }
  // Destroy window after unload
  if (s_window) {
    window_destroy(s_window);
    s_window = NULL;
  }
}

void chapter_menu_show(int book_id, const char *book_name, int chapter_count) {
  s_book_id = book_id;
  s_book_name = book_name;
  s_chapter_count = chapter_count;
  
  s_window = window_create();
  window_set_background_color(s_window, GColorBlack);
  window_set_window_handlers(s_window, (WindowHandlers) {
    .load = window_load,
    .unload = window_unload,
  });
  
  window_stack_push(s_window, true);
}
