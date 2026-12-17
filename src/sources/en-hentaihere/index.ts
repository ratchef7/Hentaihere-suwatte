import {
  ContentRating,
  NetworkClientBuilder,
  ContentStatus,
  ContentType,
  ReadingMode,
  type Chapter,
  type Content,
  type HomePage,
  type Item,
  type PagedItemList,
  type SearchRequest,
  type SortOptions,
} from "@suwatte/toolchain/types";

const BASE = "https://hentaihere.com";
const USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

type ParsedItem = Item & { webUrl: string };

export default class HentaiHere {
  static info = {
    id: "en.hentaihere.com",
    name: "HentaiHere",
    version: 4.0,
    website: BASE,
    languages: ["en"],
    rating: ContentRating.MATURE,
  };

  private client = new NetworkClientBuilder()
    .setRateLimit(2, 1)
    .setTimeout(20000)
    .setMaxRetries(1)
    .addHeader("User-Agent", USER_AGENT)
    .addHeader("Accept-Language", "en-US,en;q=0.9")
    .addHeader("Referer", BASE + "/")
    .build();

  getConfiguration() {
    return {
      urlHosts: ["hentaihere.com", "hentai.direct"],
      imageReferer: BASE + "/",
    };
  }

  private absolute(url: string): string {
    if (!url) return "";
    if (url.startsWith("//")) return "https:" + url;
    if (/^https?:\/\//i.test(url)) return url;
    return new URL(url, BASE).toString();
  }

  private decode(value: string): string {
    return value
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([\da-f]+);/gi, (_m, n) => String.fromCharCode(parseInt(n, 16)));
  }

  private text(html: string): string {
    return this.decode(
      html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    );
  }

  private attr(tag: string, name: string): string {
    const match = tag.match(new RegExp("\\b" + name + "\\s*=\\s*(['\"])(.*?)\\1", "i"));
    return match ? this.decode(match[2]) : "";
  }

  private assertAdultGateHandled(html: string): void {
    if (/Adults only/i.test(html) && /I am 18 or older, enter/i.test(html)) {
      throw new Error(
        "HentaiHere is asking for its adult-age confirmation. Open HentaiHere in Safari and complete its own age check. This source does not bypass that check.",
      );
    }
  }

  private async getHtml(url: string): Promise<string> {
    const response = await this.client.get(url);
    if (response.status < 200 || response.status >= 300) {
      throw new Error("HentaiHere returned HTTP " + response.status);
    }
    const html = response.data;
    this.assertAdultGateHandled(html);
    return html;
  }

  private extractItems(html: string): ParsedItem[] {
    const found = new Map<string, ParsedItem>();
    const anchors = html.match(/<a\b[^>]*href\s*=\s*(['"])[^'"]*\/doujinshi\/[^'"]+\1[^>]*>[\s\S]*?<\/a>/gi) ?? [];

    for (const anchor of anchors) {
      const open = anchor.match(/^<a\b[^>]*>/i)?.[0] ?? "";
      const href = this.attr(open, "href");
      if (!href) continue;
      const path = new URL(this.absolute(href)).pathname;
      if (!/^\/doujinshi\//.test(path)) continue;

      const title = this.text(anchor);
      if (!title || found.has(path)) continue;

      const imageTags = anchor.match(/<img\b[^>]*>/gi) ?? [];
      let cover = "";
      for (const img of imageTags) {
        cover = this.attr(img, "data-src") || this.attr(img, "data-original") || this.attr(img, "src");
        if (cover) break;
      }

      if (!cover) {
        const position = html.indexOf(anchor);
        const fragment = html.slice(Math.max(0, position - 1200), Math.min(html.length, position + 1800));
        const nearby = fragment.match(/<img\b[^>]*>/gi) ?? [];
        for (const img of nearby) {
          cover = this.attr(img, "data-src") || this.attr(img, "data-original") || this.attr(img, "src");
          if (cover) break;
        }
      }

      found.set(path, {
        id: path,
        title,
        coverImage: cover ? this.absolute(cover) : undefined,
        rating: ContentRating.MATURE,
        webUrl: this.absolute(path),
      });
    }
    return [...found.values()];
  }

  async getSortOptions(): Promise<SortOptions> {
    return {
      options: [
        { id: "updated", title: "Recently updated" },
        { id: "newest", title: "Newest" },
        { id: "oldest", title: "Oldest" },
        { id: "most-read", title: "Most read" },
        { id: "highest-rated", title: "Highest rated" },
        { id: "top-week", title: "Top this week" },
        { id: "top-month", title: "Top this month" },
        { id: "az", title: "A to Z" },
      ],
    };
  }

  async getSearchResults(request: SearchRequest, page: number): Promise<PagedItemList> {
    const query = (request.query ?? "").trim();
    const sort = request.sort?.key ?? "updated";
    const url = query
      ? BASE + "/search?q=" + encodeURIComponent(query) + "&page=" + page
      : BASE + "/browse?page=" + page + "&sort=" + encodeURIComponent(sort);
    const html = await this.getHtml(url);
    const items = this.extractItems(html);
    return {
      items,
      isLastPage: items.length === 0 || !/rel=["']?next|aria-label=["']?Next|page=\d+/i.test(html),
    };
  }

  async getHomePage(): Promise<HomePage> {
    return {
      feeds: [
        { id: "latest", title: "Recently updated", content: { page: "latest" } },
        { id: "trending", title: "Trending", content: { page: "trending" } },
      ],
    };
  }

  async getItemPage(key: string, page: number) {
    const sort = key === "trending" ? "top-week" : "updated";
    const html = await this.getHtml(
      BASE + "/browse?page=" + page + "&sort=" + encodeURIComponent(sort),
    );
    const items = this.extractItems(html);
    return {
      sections: [{ id: key, title: key === "trending" ? "Trending" : "Recently updated", items }],
      isLastPage: items.length === 0,
    };
  }

  async getContent(contentId: string): Promise<Content> {
    const path = contentId.startsWith("/") ? contentId : "/" + contentId;
    const html = await this.getHtml(this.absolute(path));
    const titleMatch =
      html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) ??
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? this.text(titleMatch[1]) : "HentaiHere title";
    const imageTags = html.match(/<img\b[^>]*>/gi) ?? [];
    let cover = "";
    for (const img of imageTags) {
      const candidate = this.attr(img, "data-src") || this.attr(img, "src");
      if (candidate && /hentai\.direct|cover|poster/i.test(candidate)) {
        cover = candidate;
        break;
      }
    }

    const tags = new Map<string, string>();
    const tagLinks = html.match(/<a\b[^>]*href\s*=\s*(['"])[^'"]*\/tag\/[^'"]+\1[^>]*>[\s\S]*?<\/a>/gi) ?? [];
    for (const anchor of tagLinks) {
      const open = anchor.match(/^<a\b[^>]*>/i)?.[0] ?? "";
      const href = this.attr(open, "href");
      const name = this.text(anchor);
      if (href && name) tags.set(href, name);
    }

    const artistMatch = html.match(/Artist\s*<\/[^>]+>\s*<[^>]+>\s*<a\b[^>]*>([\s\S]*?)<\/a>/i);
    const artist = artistMatch ? this.text(artistMatch[1]) : "";
    const summaryMatch = html.match(/<meta\b[^>]*name=["']description["'][^>]*>/i);
    const summary = summaryMatch ? this.attr(summaryMatch[0], "content") : "";

    return {
      title,
      coverImage: cover ? this.absolute(cover) : "",
      rating: ContentRating.MATURE,
      status: /Completed/i.test(html) ? ContentStatus.COMPLETED : ContentStatus.UNKNOWN,
      contentType: ContentType.MANGA,
      readingMode: ReadingMode.PAGED_MANGA,
      webUrl: this.absolute(path),
      summary,
      credits: artist ? [{ name: artist, role: "Artist" }] : [],
      genres: [...tags.entries()].map(([id, name]) => ({ id, title: name })),
    };
  }

  async getChapters(contentId: string): Promise<Chapter[]> {
    const path = contentId.startsWith("/") ? contentId : "/" + contentId;
    const html = await this.getHtml(this.absolute(path));
    const links = html.match(/<a\b[^>]*href\s*=\s*(['"])[^'"]*\/reader\/[^'"]+\1[^>]*>[\s\S]*?<\/a>/gi) ?? [];
    const chapters: Chapter[] = [];
    const seen = new Set<string>();

    for (const anchor of links) {
      const open = anchor.match(/^<a\b[^>]*>/i)?.[0] ?? "";
      const href = this.attr(open, "href");
      if (!href) continue;
      const readerPath = new URL(this.absolute(href)).pathname;
      if (seen.has(readerPath)) continue;
      seen.add(readerPath);
      const label = this.text(anchor) || "Chapter " + (chapters.length + 1);
      const numberMatch = label.match(/(?:chapter|ch\.?|ep\.?)[\s#-]*(\d+(?:\.\d+)?)/i);
      const number = numberMatch ? Number(numberMatch[1]) : chapters.length + 1;
      chapters.push({
        id: readerPath,
        index: chapters.length,
        number,
        title: label,
        language: "en",
        webUrl: this.absolute(readerPath),
      });
    }
    return chapters;
  }

  async getChapterPages(_contentId: string, chapterId: string) {
    const readerPath = chapterId.startsWith("/") ? chapterId : "/" + chapterId;
    const firstUrl = this.absolute(readerPath.replace(/\/page-\d+\/?$/, "/page-1"));
    const firstHtml = await this.getHtml(firstUrl);
    const countMatch =
      firstHtml.match(/page\s*1\s*of\s*(\d+)/i) ??
      firstHtml.match(/1\s*\/\s*(\d+)\s*Page/i);
    const total = countMatch ? Math.min(Number(countMatch[1]), 500) : 1;
    const pages: { url: string }[] = [];

    for (let page = 1; page <= total; page++) {
      const pageUrl = this.absolute(readerPath.replace(/\/page-\d+\/?$/, "/page-" + page));
      const html = page === 1 ? firstHtml : await this.getHtml(pageUrl);
      const imageTags = html.match(/<img\b[^>]*>/gi) ?? [];
      let image = "";
      for (const img of imageTags) {
        const src = this.attr(img, "data-src") || this.attr(img, "src");
        if (src && /hentai\.direct/i.test(src)) {
          image = src;
          break;
        }
      }
      if (!image) {
        const direct = html.match(/https?:\\?\/\\?\/[^"'\s<>]+hentai\.direct[^"'\s<>]+/i);
        if (direct) image = direct[0].replace(/\\\//g, "/");
      }
      if (image) pages.push({ url: this.absolute(image) });
    }

    if (!pages.length) {
      throw new Error("Could not locate reader images. HentaiHere may have changed its reader markup.");
    }
    return pages;
  }
}
