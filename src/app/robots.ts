import type { MetadataRoute } from "next";

const BASE_URL = process.env.NEXTAUTH_URL || "https://rollartfantasy.com";

// robots.txt generado dinámicamente (en vez de un public/robots.txt estático)
// para que apunte siempre al dominio real de cada entorno (NEXTAUTH_URL),
// sin tener que mantener un archivo aparte. Se bloquea /admin y /api porque
// no aportan nada indexable y /admin no debería aparecer en buscadores.
//
// Además se recorta el consumo de CPU de Vercel (plan Hobby): las páginas de Scores son dinámicas,
// así que se evita que los rastreadores recorran las variantes pesadas o duplicadas
// (Recap, elementos, tallies, búsquedas y filtros ?d= / ?y=) y se bloquean los rastreadores de entrenamiento de IA y
// los de SEO. Los asistentes que consultan la web a petición de un usuario (ChatGPT-User, OAI-SearchBot,
// PerplexityBot) NO se bloquean: así la web puede seguir saliendo cuando alguien le pregunta a una IA.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/api",
          "/scores/p/*/recap",
          "/scores/p/*/elements",
          "/scores/s/*/tallies",
          "/*?q=",
          "/*?recap=",
          "/*?d=",
          "/*?y=",
        ],
      },
      {
        userAgent: [
          "GPTBot",
          "ClaudeBot",
          "anthropic-ai",
          "CCBot",
          "Bytespider",
          "Amazonbot",
          "Google-Extended",
          "meta-externalagent",
          "SemrushBot",
          "AhrefsBot",
          "MJ12bot",
          "DotBot",
          "PetalBot",
        ],
        disallow: "/",
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
