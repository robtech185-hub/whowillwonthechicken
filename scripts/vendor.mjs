// ينسخ مكتبة Supabase المحلية إلى www حتى لا يعتمد التطبيق على CDN
import { mkdirSync, copyFileSync, existsSync } from "node:fs";
const src = "node_modules/@supabase/supabase-js/dist/umd/supabase.js";
if (!existsSync(src)) { console.error("Missing " + src); process.exit(1); }
mkdirSync("www/js/vendor", { recursive: true });
copyFileSync(src, "www/js/vendor/supabase.js");
console.log("vendored supabase.js");
