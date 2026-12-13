import type { MetadataRoute } from "next";

const AI_CRAWLERS = [
  "meta-externalagent",
  "meta-externalfetcher",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "Bytespider",
  "CCBot",
  "Amazonbot",
  "PerplexityBot",
  "Applebot-Extended",
  "Google-Extended",
  "cohere-ai",
  "Diffbot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      ...AI_CRAWLERS.map((userAgent) => ({
        userAgent,
        disallow: "/",
      })),
      {
        userAgent: "*",
        allow: ["/", "/demo", "/privacy"],
        disallow: ["/*?*", "/t/", "/join/", "/settings", "/api/"],
      },
    ],
  };
}
