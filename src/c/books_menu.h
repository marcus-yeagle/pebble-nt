#pragma once
#include <pebble.h>

/**
 * Books Menu - Main navigation for NT Reader
 *
 * Displays:
 * - Row 0: Daily Gospel (fetches USCCB reference)
 * - Rows 1-27: NT books (Matthew through Revelation)
 */

/**
 * Create the main books menu window.
 * @return Pointer to the created window
 */
Window* books_menu_create(void);

/**
 * Destroy the books menu window and free its resources.
 * @param window The window to destroy
 */
void books_menu_destroy(Window *window);
