const https = require("https");

const cache = new Map();
const CACHE_MS = 6 * 60 * 60 * 1000;

function fetchSriLankaHolidays(year, { force = false } = {}) {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return Promise.reject(new Error("Invalid holiday year"));
  const cached = cache.get(year);
  if (!force && cached && Date.now() - cached.at < CACHE_MS) return Promise.resolve(cached.data);
  return new Promise((resolve, reject) => {
    const request = https.get(`https://nivadu.sandaru.one/v1/${year}`, { headers: { Accept: "application/json" } }, response => {
      if (response.statusCode !== 200) { response.resume(); reject(new Error(`Holiday provider returned ${response.statusCode}`)); return; }
      let body = "";
      response.setEncoding("utf8");
      response.on("data", chunk => { body += chunk; if (body.length > 500000) request.destroy(new Error("Holiday response too large")); });
      response.on("error", reject);
      response.on("end", () => {
        try {
          const data = JSON.parse(body);
          if (!Array.isArray(data.holidays) || !data.range || !String(data.range.from).startsWith(`${year}-`)) throw new Error("Invalid holiday provider response");
          const holidays = data.holidays.map(h => ({
            id: String(h.id || ""), date: String(h.date || ""), name: String(h.name || ""),
            categories: Array.isArray(h.gazette) ? h.gazette.filter(x => ["public", "bank", "mercantile"].includes(x)) : [],
            poya: h.poya === true, tentative: h.tentative === true,
          })).filter(h => h.id && h.name && new RegExp(`^${year}-\\d{2}-\\d{2}$`).test(h.date));
          const result = { holidays, source: data.meta?.source || "Nivadu", lastUpdated: data.meta?.lastUpdated || null };
          cache.set(year, { at: Date.now(), data: result });
          resolve(result);
        } catch (error) { reject(error); }
      });
    });
    request.setTimeout(10000, () => request.destroy(new Error("Holiday provider timed out")));
    request.on("error", reject);
  });
}

const CATEGORY_TYPES = {
  public: { name: "Public Holiday", aliases: ["public holiday", "public"] },
  bank: { name: "Bank Holiday", aliases: ["bank holiday", "bank"] },
  mercantile: { name: "Mercantile Holiday", aliases: ["mercantile holiday", "mercantile"] },
  poya: { name: "Poya", aliases: ["poya", "poya day", "poya holiday"] },
};

async function ensureSriLankaHolidayTypes(db, holidays) {
  const categories = new Set();
  let added = 0;
  for (const holiday of holidays) {
    for (const category of holiday.categories || []) if (CATEGORY_TYPES[category]) categories.add(category);
    if (holiday.poya) categories.add("poya");
  }
  for (const category of categories) {
    const { name, aliases } = CATEGORY_TYPES[category];
    const [result] = await db.query(
      "INSERT INTO holiday_types (name) SELECT ? WHERE NOT EXISTS (SELECT 1 FROM holiday_types WHERE LOWER(TRIM(name)) IN (?))",
      [name, aliases],
    );
    added += Number(result.affectedRows || 0);
  }
  return added;
}

async function syncSriLankaHolidayTypes(db, year, options) {
  const { holidays } = await fetchSriLankaHolidays(year, options);
  if (!holidays.length) throw new Error("No holiday data available for this year");
  return ensureSriLankaHolidayTypes(db, holidays);
}

module.exports = { fetchSriLankaHolidays, ensureSriLankaHolidayTypes, syncSriLankaHolidayTypes };
