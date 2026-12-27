# Well Versed (Electron)

The interface is Electron (`src/`). Speech, on-device AI, face and posture checks run in a small
Swift helper (`native/main.swift`) built from the analysis code in `../versed`.

Needs macOS 26.4 or later on Apple silicon, Xcode, and Apple Intelligence turned on.

- `npm install`: first-time setup
- `npm start`: run it; edits in `src/renderer` show up in the open window
- `npm test`: import, analyze, play, seek, rename and delete, using throwaway data
- `npm run build`: make `dist/mac-arm64/Well Versed.app`

Videos and results are kept in `~/Library/Application Support/Well Versed`.
