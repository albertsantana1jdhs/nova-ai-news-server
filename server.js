
const express = require("express");
const Parser = require("rss-parser");

const app = express();
const parser = new Parser();
const PORT = process.env.PORT || 3000;

const feeds = [
  {
    category: "Gobierno",
    query: "República Dominicana gobierno"
  },
  {
    category: "Educación",
    query: "República Dominicana educación"
  },
  {
    category: "Economía",
    query: "República Dominicana economía préstamos deuda"
  },
  {
    category: "Política",
    query: "República Dominicana política Congreso"
  },
  {
    category: "Corrupción e investigaciones",
    query: "República Dominicana corrupción investigación"
  },
  {
    category: "Internacional",
    query: "noticias internacionales"
  }
];

let cachedNews = [];
let lastUpdate = 0;
let updating = false;

function feedUrl(query) {
  return "https://news.google.com/rss/search?q=" +
    encodeURIComponent(query) +
    "&hl=es-419&gl=DO&ceid=DO:es-419";
}

async function getNews() {
  if (
    Date.now() - lastUpdate < 10 * 60 * 1000 &&
    cachedNews.length
  ) {
    return cachedNews;
  }

  if (updating) return cachedNews;

  updating = true;

  try {
    const results = await Promise.allSettled(
      feeds.map(async (feed) => {
        const response = await fetch(feedUrl(feed.query), {
          headers: {
            "User-Agent": "NovaAINews/1.0"
          },
          signal: AbortSignal.timeout(12000)
        });

        if (!response.ok) {
          throw new Error("Fuente no disponible");
        }

        const xml = await response.text();
        const parsed = await parser.parseString(xml);

        return (parsed.items || []).slice(0, 10).map(item => ({
          title: item.title || "Sin título",
          link: item.link || "",
          publishedAt: item.isoDate || item.pubDate || null,
          source: item.source?.name || parsed.title || "Google News",
          category: feed.category
        }));
      })
    );

    const articles = results
      .filter(result => result.status === "fulfilled")
      .flatMap(result => result.value);

    if (articles.length) {
      const unique = new Map();

      for (const article of articles) {
        const key = article.link || article.title;

        if (!unique.has(key)) {
          unique.set(key, article);
        }
      }

      cachedNews = [...unique.values()].sort(
        (a, b) =>
          new Date(b.publishedAt || 0) -
          new Date(a.publishedAt || 0)
      );

      lastUpdate = Date.now();
    }

    return cachedNews;

  } finally {
    updating = false;
  }
}

app.get("/", (req, res) => {
  res.json({
    name: "Nova AI News API",
    status: "online",
    endpoint: "/api/news"
  });
});

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    cachedArticles: cachedNews.length
  });
});

app.get("/api/news", async (req, res) => {
  try {
    const news = await getNews();

    res.set("Cache-Control", "public, max-age=60");

    res.json({
      success: news.length > 0,
      total: news.length,
      lastUpdate: lastUpdate || null,
      articles: news
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: "No se pudieron consultar las noticias.",
      articles: cachedNews
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `Nova AI News activo en el puerto ${PORT}`
  );
});
