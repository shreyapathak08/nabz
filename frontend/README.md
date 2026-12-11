# Nabz – frontend

React 19 + Vite + TypeScript + Tailwind CSS v4. See the root README for the full picture.

```bash
cp .env.example .env      # VITE_API_URL=http://localhost:8080
npm install
npm run dev               # http://localhost:5173
npm run build             # production build in dist/
```

- `src/pages/patient` – Home, Book (doctor → time → details), Confirmation, My booking
- `src/pages/staff` – Login, Queue (live), Patient detail, Walk-in
- `src/lib/api.ts` – typed API client · `src/i18n.ts` – English / हिन्दी strings
- Design tokens (Sage & Clay palette, fonts) live in `src/index.css`
