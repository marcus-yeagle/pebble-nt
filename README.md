# NT Reader

[![Pebble SDK 3](https://img.shields.io/badge/Pebble%20SDK-3.x-orange)](https://developer.rebble.io/developer.pebble.com/index.html)
[![Language: C](https://img.shields.io/badge/language-C-blue.svg)](https://en.wikipedia.org/wiki/C_(programming_language))
[![Language: JavaScript](https://img.shields.io/badge/language-JavaScript-yellow.svg)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Platform: Pebble](https://img.shields.io/badge/platform-Pebble-lightgrey.svg)](https://rebble.io/)

A New Testament reader for Pebble smartwatches featuring daily Gospel readings and an RSVP speed-reading mode.

## Features

- **Daily Gospel** — Automatically fetches today's Gospel reading from the Catholic liturgical calendar
- **Full New Testament** — Browse all 27 books of the New Testament (Douay-Rheims translation)
- **RSVP Reader** — Speed-read passages using Rapid Serial Visual Presentation
- **Offline Support** — Caches readings for offline access
- **All Pebble Models** — Supports Aplite, Basalt, Chalk, Diorite, and Emery platforms

## Screenshots

<!-- Add screenshots here -->
| Daily Gospel | Book Selection | RSVP Reader |
|:---:|:---:|:---:|
| *screenshot* | *screenshot* | *screenshot* |

## Installation

### From Rebble App Store

Search for "NT Reader" in the [Rebble App Store](https://apps.rebble.io/).

### Manual Installation

1. Download the latest `.pbw` file from [Releases](../../releases)
2. Open on your phone with the Pebble app installed
3. Tap to install

## Development

### Prerequisites

- [Pebble SDK](https://developer.rebble.io/developer.pebble.com/sdk/index.html) (via Rebble)
- Node.js (for JS companion app)

### Building

```bash
# Configure the build
pebble build

# Install to emulator
pebble install --emulator basalt

# Install to watch (with phone connected)
pebble install --phone YOUR_PHONE_IP
```

### Project Structure

```
pebble-NT/
├── src/
│   ├── c/                    # Watch-side C code
│   │   ├── nt_reader.c       # Main app entry
│   │   ├── books_menu.c      # Book/chapter selection UI
│   │   ├── reader_window.c   # Passage display
│   │   └── rsvp_reader.c     # RSVP speed-reading mode
│   └── pkjs/                 # Phone-side JavaScript
│       ├── index.js          # Message handling & API calls
│       └── bible/nt/         # Bundled Douay-Rheims NT (JSON)
├── resources/
│   └── icon.png              # App icon
├── package.json              # Pebble app manifest
└── wscript                   # WAF build configuration
```

## How It Works

1. **Watch → Phone**: User selects a reading; watch sends request via Bluetooth
2. **Phone → API**: For daily readings, phone fetches from [OLV Reading API](https://olv-reading-app.onrender.com/api/readings)
3. **Phone → Watch**: Phone extracts/segments text and sends back to watch
4. **Display**: Watch displays text in traditional scroll or RSVP mode

## Configuration

RSVP settings can be configured via the Pebble app on your phone:

| Setting | Default | Description |
|---------|---------|-------------|
| WPM | 300 | Words per minute |
| Words per chunk | 1 | Words shown at once |
| Pause on punctuation | On | Pause at sentence ends |
| Show progress | Off | Display progress bar |

## API

Daily readings are fetched from the OLV Reading API:

```
GET https://olv-reading-app.onrender.com/api/readings/MMDDYY?lang=en
```

Returns the full Liturgy of the Word including First Reading, Psalm, Alleluia, and Gospel.

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## Documentation

- [CHANGELOG.md](CHANGELOG.md) — Version history and notable changes
- [docs/plans/](docs/plans/) — Archived development plans and architecture decisions

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- [Rebble](https://rebble.io/) for keeping Pebble alive
- [USCCB](https://bible.usccb.org/) for liturgical calendar data
- Douay-Rheims Bible (public domain)

---

Made with ⌚ for Pebble
