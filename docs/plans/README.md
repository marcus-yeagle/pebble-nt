# Development Plans

This directory contains archived development plans created during AI-assisted coding sessions. These plans document the reasoning, architecture decisions, and implementation details for significant features or changes.

## Purpose

- **Historical record**: Understand why decisions were made
- **Onboarding**: Help new contributors understand the codebase evolution
- **Reference**: Build on previous work without re-discovering context
- **Learning**: Review what worked and what didn't

## Plan Format

Each plan follows a consistent structure:

```markdown
# Plan NNN: Title

**Date**: YYYY-MM-DD
**Status**: Planned | In Progress | Completed | Abandoned
**Agent Session**: (optional) session identifier

## Problem / Overview
## Solution / Architecture
## Changes Made
## Files Modified
## Testing
## Future Considerations
```

## Plans Index

| # | Title | Date | Status |
|---|-------|------|--------|
| [001](001-initial-architecture.md) | Initial Architecture | 2026-02-03 | Completed |
| [002](002-olv-api-migration.md) | OLV API Migration | 2026-02-04 | Completed |

## Adding New Plans

When making significant changes:

1. Create a new file: `NNN-short-description.md`
2. Use the next sequential number
3. Fill in the standard sections
4. Update this README's index table

## Naming Convention

```
NNN-short-kebab-case-description.md
```

Examples:
- `001-initial-architecture.md`
- `002-olv-api-migration.md`
- `003-add-old-testament.md`
