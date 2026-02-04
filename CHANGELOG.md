# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-02-04

### Changed

- **Daily Gospel API**: Switched from USCCB HTML scraping to OLV Reading API
  - Now fetches from `https://olv-reading-app.onrender.com/api/readings/MMDDYY?lang=en`
  - Returns clean JSON instead of requiring fragile HTML regex parsing
  - Gospel text comes directly from API (no longer needs local Bible file lookup)
  - Improved reliability and error handling

### Added

- Project documentation
  - README.md with badges, installation, and development instructions
  - LICENSE (MIT)
  - CHANGELOG.md (this file)
  - .gitignore for Pebble projects
  - `docs/plans/` directory for archiving development plans

## [1.0.0] - 2026-02-03

### Added

- Initial release of NT Reader for Pebble
- **Daily Gospel**: Fetches today's Gospel reading from Catholic liturgical calendar
- **Full New Testament**: All 27 books of the Douay-Rheims translation
- **RSVP Reader**: Rapid Serial Visual Presentation speed-reading mode
  - Configurable WPM (words per minute)
  - Adjustable words per chunk
  - Punctuation pause option
  - Progress bar display option
- **Navigation**: Book list → Chapter selection → Reader
- **Offline Support**: 
  - Bible text bundled locally (no internet required)
  - Daily Gospel cached in localStorage for offline fallback
- **Platform Support**: Aplite, Basalt, Chalk, Diorite, Emery
- **Settings**: Phone-side configuration page for RSVP settings

### Technical

- Watch-side C implementation with MenuLayer navigation
- Phone-side JavaScript for API calls and text segmentation
- AppMessage protocol for watch ↔ phone communication
- Smart text chunking respecting Aplite memory limits (~380 chars, ~110 words)

---

[Unreleased]: https://github.com/username/pebble-NT/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/username/pebble-NT/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/username/pebble-NT/releases/tag/v1.0.0
