// Maps a website to a category. This runs only on the laptop: websites never leave it, only the category does.
// Edit these lists to suit your participants (e.g. add your university's learning platform).

const LISTS = {
  social: [
    "facebook.com", "instagram.com", "x.com", "twitter.com", "tiktok.com", "reddit.com", "snapchat.com",
    "linkedin.com", "pinterest.com", "tumblr.com", "threads.net", "threads.com", "discord.com", "whatsapp.com",
    "web.telegram.org", "messenger.com", "quora.com", "sharechat.com", "bsky.app", "mastodon.social", "9gag.com",
    "kooapp.com", "vk.com", "weibo.com", "bereal.com",
  ],
  video: [
    "youtube.com", "youtu.be", "netflix.com", "primevideo.com", "hotstar.com", "jiocinema.com", "disneyplus.com",
    "hulu.com", "max.com", "twitch.tv", "kick.com", "vimeo.com", "dailymotion.com", "zee5.com", "sonyliv.com",
    "mxplayer.in", "crunchyroll.com", "spotify.com", "music.youtube.com", "gaana.com", "jiosaavn.com",
    "soundcloud.com", "apple.com/tv", "tv.apple.com",
  ],
  games: [
    "poki.com", "crazygames.com", "miniclip.com", "roblox.com", "chess.com", "lichess.org", "steampowered.com",
    "steamcommunity.com", "epicgames.com", "itch.io", "y8.com", "friv.com", "agame.com", "coolmathgames.com",
    "armorgames.com", "kongregate.com", "addictinggames.com", "slither.io", "krunker.io", "geoguessr.com",
    "gamepix.com", "1001games.com", "now.gg", "xbox.com/play", "play.geforcenow.com",
  ],
  study: [
    "classroom.google.com", "docs.google.com", "drive.google.com", "sheets.google.com", "slides.google.com",
    "scholar.google.com", "meet.google.com", "instructure.com", "blackboard.com", "brightspace.com",
    "coursera.org", "edx.org", "khanacademy.org", "udemy.com", "wikipedia.org", "stackoverflow.com",
    "stackexchange.com", "github.com", "gitlab.com", "overleaf.com", "notion.so", "jstor.org",
    "researchgate.net", "arxiv.org", "sciencedirect.com", "springer.com", "link.springer.com", "ieee.org",
    "acm.org", "ncbi.nlm.nih.gov", "nptel.ac.in", "swayam.gov.in", "geeksforgeeks.org", "w3schools.com",
    "leetcode.com", "hackerrank.com", "duolingo.com", "quizlet.com", "chegg.com", "byjus.com", "unacademy.com",
    "brilliant.org", "desmos.com", "wolframalpha.com", "grammarly.com", "zotero.org", "mendeley.com",
    "office.com", "onedrive.live.com", "teams.microsoft.com", "zoom.us", "chatgpt.com", "chat.openai.com",
    "claude.ai", "gemini.google.com", "perplexity.ai", "kaggle.com", "colab.research.google.com",
  ],
};

// University / education domains anywhere in the world count as study.
const STUDY_SUFFIXES = [".edu", ".ac.in", ".ac.uk", ".edu.in", ".edu.au", ".ac.nz", ".ac.jp", ".edu.sg", ".ac.za"];
const STUDY_WORDS = ["moodle", "canvas", "lms.", "elearning", "e-learning", "learn."];

function matches(host, path, entry) {
  const slash = entry.indexOf("/");
  if (slash > 0) {
    const h = entry.slice(0, slash);
    return (host === h || host.endsWith("." + h)) && path.startsWith(entry.slice(slash));
  }
  return host === entry || host.endsWith("." + entry);
}

/** Returns "social" | "video" | "games" | "study" | "other". */
export function categorize(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return "other";
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return "other"; // new tab, settings, PDFs on disk…
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const path = u.pathname.toLowerCase();
  // Most specific first: music.youtube.com is video, scholar.google.com is study, etc.
  for (const cat of ["study", "games", "video", "social"]) {
    if (LISTS[cat].some((e) => matches(host, path, e))) return cat;
  }
  if (STUDY_SUFFIXES.some((s) => host.endsWith(s)) || STUDY_WORDS.some((w) => host.includes(w))) return "study";
  return "other";
}

export const CATEGORIES = ["social", "video", "games", "study", "other"];
