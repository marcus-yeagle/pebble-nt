#pragma once
#include <pebble.h>

/**
 * Chapter Menu - Chapter selection for a specific NT book
 *
 * Shows a numbered list of chapters. Selecting a chapter
 * opens the reader window for that chapter.
 */

/**
 * Show the chapter selection menu for a specific book.
 * @param book_id The book index (0-26)
 * @param book_name Display name of the book
 * @param chapter_count Number of chapters in the book
 */
void chapter_menu_show(int book_id, const char *book_name, int chapter_count);
