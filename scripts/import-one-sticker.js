#!/usr/bin/env node
// Einmal-Import eines einzelnen Legacy-Stickers (Bild + DB-Row).
// Läuft mit Service-Role-Key, weil Legacy-Insert und Upload nach legacy/ die
// RLS umgehen. Idempotent: Unique-Index auf image_path (where is_legacy)
// verhindert Dubletten.
//
// Ausführen (Key bleibt in deinem Terminal, nicht im Chat):
//   cd scripts
//   SUPABASE_SERVICE_ROLE_KEY="<dein-service-role-key>" node import-one-sticker.js
//
// SUPABASE_URL ist der öffentliche Projekt-URL und unten voreingestellt.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..");
const BUCKET = "stickers";

// ── Sticker-Daten ─────────────────────────────────────────────
const STICKER = {
  localImage: "WhatsApp Image 2026-07-03 at 08.24.57.jpeg", // im Projekt-Root
  storageKey: "legacy/heiland-gelsenkirchen.jpeg",
  contentType: "image/jpeg",
  legacy_finder_name: "Sasas Bruder",
  title: "Gelsenkirchen",               // Ort (Konvention der Legacy-Sticker)
  description: "Ein Abbild des Heilands",
  latitude: 51.551312,
  longitude: 7.075946,
  found_at: "2026-07-03T08:24:57+02:00", // aus dem Bild-Zeitstempel
};

const SUPABASE_URL = process.env.SUPABASE_URL || "https://hyrrryazboxkfimcunzu.supabase.co";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SERVICE_KEY) {
  console.error("Fehlt: SUPABASE_SERVICE_ROLE_KEY (Env-Variable) setzen.");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const buf = await readFile(resolve(REPO_ROOT, STICKER.localImage));

const { error: upErr } = await supabase.storage
  .from(BUCKET)
  .upload(STICKER.storageKey, buf, { contentType: STICKER.contentType, upsert: true });
if (upErr) {
  console.error("Upload fehlgeschlagen:", upErr.message);
  process.exit(1);
}
console.log("Bild hochgeladen:", `${BUCKET}/${STICKER.storageKey}`);

const { error } = await supabase.from("stickers").insert({
  is_legacy: true,
  uploader_id: null,
  legacy_finder_name: STICKER.legacy_finder_name,
  image_path: STICKER.storageKey,
  title: STICKER.title,
  description: STICKER.description,
  latitude: STICKER.latitude,
  longitude: STICKER.longitude,
  found_at: STICKER.found_at,
});

if (error && error.code === "23505") {
  console.log("Sticker existiert bereits (image_path schon vorhanden) – übersprungen.");
  process.exit(0);
}
if (error) {
  console.error("Insert fehlgeschlagen:", error.message);
  process.exit(1);
}
console.log(`Sticker angelegt: "${STICKER.title}" von ${STICKER.legacy_finder_name}.`);
