async function searchEximbank(query) {
  const origin = "https://eximbank.com.vn";
  const api = `${origin}/api/front/v1/`;
  const stopWords = new Set([
    "a", "ban", "biet", "cho", "co", "cua", "duoc", "gi", "hay", "hom",
    "giup", "khong", "la", "nao", "nay", "nhu", "o", "tai", "thi", "theo",
    "tim", "toi", "ve", "voi", "xin", "exim", "eximbank",
  ]);
  if (typeof query !== "string") return [];

  const trimmed = query.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!trimmed || trimmed.length > 130) return [];
  if (/(?:\d[\s().-]*){6}|@|https?:|www\.|\b(?:cccd|cmnd|otp|cvv|cvc|pin)\s*[:=]/iu.test(trimmed)) return [];

  const keyword = trimmed.replace(/[^\p{L}\p{M}\p{N} .&-]+/gu, " ").replace(/\s+/g, " ").trim();
  const normalize = (value) => value.toLowerCase().normalize("NFD")
    .replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, " ").trim();
  const words = [...new Set(normalize(keyword).split(" ").filter((word) => word && !stopWords.has(word)))];
  if (!words.length) return [];

  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 3600);
  const get = async (path, params) => {
    const url = new URL(path, api);
    url.search = new URLSearchParams(params).toString();
    const response = await fetch(url, {
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: abort.signal,
    });
    if (!response.ok) throw new Error("Eximbank search is unavailable");
    return response.json();
  };

  const clean = (value) => {
    if (typeof value !== "string") return "";
    const fragment = document.createElement("template");
    fragment.innerHTML = value.slice(0, 24000).replace(/<\/(?:p|li|tr|h[1-6])>|<br\s*\/?>/gi, "$&\n");
    fragment.content.querySelectorAll("script, style, iframe, object, embed, template").forEach((node) => node.remove());
    return fragment.content.textContent.replace(/\p{Cf}/gu, "").replace(/#([^#]+)#/g, "$1")
      .replace(/\s+/g, " ").trim();
  };

  try {
    const { data } = await get("searchable", { keyword, page: "1", limit: "20" });
    if (!Array.isArray(data)) return [];

    const candidates = [];
    const urls = new Set();
    for (const page of data.slice(0, 20)) {
      const seo = page?._seoPaths;
      const path = seo?.paths?.vi || seo?.path;
      if (seo?.type !== "direct" || typeof path !== "string" || !/^vi(?:\/[a-z0-9][a-z0-9_-]*)+\/?$/.test(path)) continue;
      if (page.published_end && Date.parse(page.published_end) < Date.now()) continue;

      const url = new URL(`/${path}`, origin).href;
      if (urls.has(url)) continue;

      const title = clean(page.title).slice(0, 190);
      const name = normalize(title);
      const titleWords = new Set(name.split(" "));
      const matches = words.filter((word) => titleWords.has(word)).length;
      if (!title || matches < Math.ceil(words.length / 2)) continue;

      const phrase = ` ${name} `.includes(` ${words.join(" ")} `);
      candidates.push({ path, title, url, description: page.short_description, score: matches * 2 + (phrase ? 3 : 0) });
      urls.add(url);
    }

    candidates.sort((first, second) => second.score - first.score);
    return await Promise.all(candidates.slice(0, 4).map(async (candidate, index) => {
      let description = candidate.description;
      try {
        const { data: page } = await get("seo-entity", { path: candidate.path });
        if (page?._seoPaths?.paths?.vi === candidate.path && page._seoPaths.type === "direct") {
          description = page.long_description || page.body || description;
        }
      } catch {
        // Search results can still provide a link when a detail page is unavailable.
      }

      const text = clean(description);
      const facts = text.length > 25 && normalize(text) !== normalize(candidate.title) ? [text.slice(0, 1100)] : [];
      return { id: `WEB_${"ABCD"[index]}`, title: candidate.title, url: candidate.url, topics: [], facts };
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}
