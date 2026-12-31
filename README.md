# Reading List — Offline-First Book & Bookmark Tracker

A cross-platform **React Native + Expo Router** mobile app for tracking books, reading progress, stats, and AI-powered recommendations — built offline-first with **SQLite**, **Google Books & Open Library** search, and **Google Gemini** taste-aligned discovery.

## Features
- **Library Shelves (`Library` tab):** Organize books across reading statuses, track current page progress with quick page-update modals, log finished books with ratings & notes, or add custom entries manually.
- **Online Book Search:** Search titles and authors via **Google Books** with automatic **Open Library** fallback, normalized genres, cover art caching, and ISBN metadata.
- **AI Discovery (`Discover` tab):** Get taste-aligned book recommendations powered by **Google Gemini** and verified live against online book metadata.
- **Reading Statistics (`Stats` tab):** Track reading volume, completion progress, genre distribution, and AI-assisted reading insights.
- **Offline-First & Backup (`Settings` tab):** Persists everything locally in **Expo SQLite** with full JSON backup export & restore, light/dark themes, and in-app API key testing.

## Tech Stack
- **Framework:** React Native, Expo (Expo Router), TypeScript
- **Local Storage:** `expo-sqlite`, `expo-file-system`, `expo-sharing`
- **APIs:** Google Books API, Open Library API, Google Gemini API

## Getting Started

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables (optional)**
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   ```env
   EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_api_key
   EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY=your_google_books_api_key
   ```
   *(API keys can also be entered and tested directly inside the app's **Settings** tab.)*

3. **Run the app**
   ```bash
   npm start
   ```
   Scan the QR code with **Expo Go**, or run `npm run android` / `npm run ios`.

## License
[MIT](LICENSE)
