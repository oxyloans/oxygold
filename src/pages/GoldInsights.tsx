import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Calendar, Clock, ExternalLink, Info, Maximize2, Sparkles, X } from "lucide-react";
import LandingHeader from "./LandingpageHeader";
import OxyGoldFooter from "../components/OxyGoldFooter";
import { API_BASE_URL } from "../Config";
import TokenManager from "../utils/tokenManager";

const PUBLISHED_REPORTS_URL = `${API_BASE_URL}/ai-automation/oxy-gold/daily-report/published`;

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type GoldReport = {
  id: number;
  reportDate: string;
  title: string;
  summary: string;
  reportContent: string;
  imageUrl?: string | null;
};

type TableBlock = { type: "table"; headers: string[]; rows: string[][] };

type Block =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "facts"; items: { label: string; value: string }[] }
  | TableBlock;

type Section = { title: string | null; blocks: Block[] };

type KeyFigure = { label: string; caption: string; value: string; change: string | null };

type ChartRow = { label: string; text: string; low: number; high: number };

/* ------------------------------------------------------------------ */
/* API response                                                        */
/* ------------------------------------------------------------------ */

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseReport(item: unknown): GoldReport {
  if (!isObject(item)) {
    throw new Error("The Gold Insights service returned an invalid report.");
  }

  if (
    typeof item.id !== "number" ||
    typeof item.reportDate !== "string" ||
    typeof item.title !== "string" ||
    typeof item.summary !== "string" ||
    typeof item.reportJson !== "string"
  ) {
    throw new Error("A published Gold Insights report is missing required fields.");
  }

  let content: unknown;
  try {
    content = JSON.parse(item.reportJson);
  } catch {
    throw new Error(`The report "${item.title}" contains invalid report data.`);
  }

  if (!isObject(content) || typeof content.reportContent !== "string") {
    throw new Error(`The report "${item.title}" does not contain readable content.`);
  }

  return {
    id: item.id,
    reportDate: typeof content.reportDate === "string" ? content.reportDate : item.reportDate,
    title: typeof content.title === "string" ? content.title : item.title,
    summary: typeof content.summary === "string" ? content.summary : item.summary,
    reportContent: content.reportContent,
    imageUrl: typeof item.imageUrl === "string" ? item.imageUrl : null,
  };
}

function parseReportsResponse(value: unknown): GoldReport[] {
  if (!isObject(value) || typeof value.success !== "boolean" || !Array.isArray(value.data)) {
    throw new Error("The Gold Insights service returned an unexpected response.");
  }

  if (!value.success) {
    throw new Error(typeof value.message === "string" ? value.message : "Gold Insights could not be loaded.");
  }

  // A new report is added every day, so one broken report must not hide the others.
  const reports: GoldReport[] = [];
  let firstError: unknown = null;
  for (const item of value.data) {
    try {
      reports.push(parseReport(item));
    } catch (reportError) {
      firstError ??= reportError;
      console.warn("Skipped a Gold Insights report:", reportError);
    }
  }
  if (reports.length === 0 && firstError) throw firstError;

  // Newest report first.
  return reports.sort(
    (a, b) => (toDate(b.reportDate)?.getTime() ?? 0) - (toDate(a.reportDate)?.getTime() ?? 0) || b.id - a.id,
  );
}

/** Reads "2026-12-22" and also written dates such as "22 December 2026". */
function toDate(date: string): Date | null {
  const parsedDate = new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00` : date);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

function formatReportDate(date: string): string {
  return (
    toDate(date)?.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) ?? date
  );
}

function estimateReadTime(content: string): string {
  const words = content
    .replace(/[#*|>`_-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 200));
  return `${minutes} min read`;
}

function simplifyMarketJargon(text: string): string {
  return text
    .replace(/\bbearish bias\s*;\s*/gi, "Downward trend — ")
    .replace(/\bbullish bias\s*;\s*/gi, "Upward trend — ")
    .replace(/\bneutral bias\s*;\s*/gi, "Steady trend — ")
    .replace(/\bbearish bias\b/gi, "Downward trend")
    .replace(/\bbullish bias\b/gi, "Upward trend")
    .replace(/\bneutral bias\b/gi, "Steady trend")
    .replace(/\bintraday quote snapshot at\b/gi, "price checked today at")
    .replace(/\bintraday quote snapshot\b/gi, "price checked today");
}

function getCardExcerpt(report: GoldReport): string {
  const source = report.summary.trim() || report.reportContent;
  return simplifyMarketJargon(
    source
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/^\s*#{1,6}\s+/gm, "")
      .replace(/\|/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

/* ------------------------------------------------------------------ */
/* Report text -> blocks                                               */
/* ------------------------------------------------------------------ */

const BULLET = /^\s*[-*•]\s+/;
const NUMBERED = /^\s*\d+[.)]\s+/;
const HASH_HEADING = /^\s*#{1,6}\s+/;
const FACT = /^([^:]{2,40}):\s+(\S.{0,59})$/;

const isPipeRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);
const isTableRow = (line: string) => line.includes("\t") || isPipeRow(line);

function splitRow(line: string): string[] {
  const cells = isPipeRow(line) ? line.trim().slice(1, -1).split("|") : line.split("\t");
  return cells.map((cell) => cell.trim());
}

function toTable(lines: string[]): TableBlock {
  const [headers, ...rows] = lines
    .map(splitRow)
    // Markdown separator row: |---|---|
    .filter((cells) => !cells.every((cell) => /^:?-{2,}:?$/.test(cell)));
  return { type: "table", headers, rows };
}

function looksLikeTitle(line: string): boolean {
  const text = line.trim();
  return text.length <= 70 && !/[.!?:;,]$/.test(text);
}

function textToBlock(lines: string[]): Block {
  const facts = lines.map((line) => line.trim().replace(/\*\*/g, "").match(FACT));
  if (lines.length > 1 && facts.every(Boolean)) {
    return {
      type: "facts",
      items: facts.map((match) => ({ label: match![1].trim(), value: match![2].trim() })),
    };
  }
  return { type: "paragraph", text: lines.map((line) => line.trim()).join("\n") };
}

function parseBlocks(content: string): Block[] {
  const blocks: Block[] = [];

  for (const chunk of content.replace(/\r\n?/g, "\n").split(/\n[^\S\t\n]*\n/)) {
    const lines = chunk.split("\n").filter((line) => line.trim());
    if (lines.length === 0) continue;

    // A single short line on its own is a heading.
    if (lines.length === 1 && !isTableRow(lines[0]) && !BULLET.test(lines[0])) {
      const line = lines[0].trim();
      const bare = line.replace(/\*\*/g, "");
      const isFact = FACT.test(bare);
      if (HASH_HEADING.test(line) || NUMBERED.test(line) || (looksLikeTitle(bare) && !isFact)) {
        blocks.push({ type: "heading", text: bare.replace(HASH_HEADING, "") });
        continue;
      }
    }

    let index = 0;
    let text: string[] = [];
    const flushText = () => {
      if (text.length) blocks.push(textToBlock(text));
      text = [];
    };
    const takeWhile = (test: (line: string) => boolean) => {
      const start = index;
      while (index < lines.length && test(lines[index])) index += 1;
      return lines.slice(start, index);
    };

    while (index < lines.length) {
      const line = lines[index];
      const next = lines[index + 1];

      if (isTableRow(line) && next !== undefined && isTableRow(next)) {
        flushText();
        blocks.push(toTable(takeWhile(isTableRow)));
      } else if (HASH_HEADING.test(line)) {
        flushText();
        blocks.push({ type: "heading", text: line.replace(HASH_HEADING, "").replace(/\*\*/g, "").trim() });
        index += 1;
      } else if (BULLET.test(line)) {
        flushText();
        const items = takeWhile((value) => BULLET.test(value));
        blocks.push({ type: "list", ordered: false, items: items.map((value) => value.replace(BULLET, "")) });
      } else if (NUMBERED.test(line) && next !== undefined && NUMBERED.test(next)) {
        flushText();
        const items = takeWhile((value) => NUMBERED.test(value));
        blocks.push({
          type: "list",
          ordered: true,
          items: items.map((value) => value.replace(NUMBERED, "")),
        });
      } else if (
        text.length === 0 &&
        next !== undefined &&
        (NUMBERED.test(line) ||
          isTableRow(next) ||
          BULLET.test(next) ||
          (!FACT.test(line.trim()) && FACT.test(next.trim()))) &&
        looksLikeTitle(line.replace(/\*\*/g, ""))
      ) {
        // Short title sitting directly above its table, list or text.
        blocks.push({ type: "heading", text: line.replace(/\*\*/g, "").trim() });
        index += 1;
      } else {
        text.push(line);
        index += 1;
      }
    }
    flushText();
  }

  return blocks;
}

function toSections(blocks: Block[]): Section[] {
  const sections: Section[] = [];
  for (const block of blocks) {
    if (block.type === "heading") {
      sections.push({ title: block.text, blocks: [] });
    } else {
      if (sections.length === 0) sections.push({ title: null, blocks: [] });
      sections[sections.length - 1].blocks.push(block);
    }
  }
  return sections;
}

/* ------------------------------------------------------------------ */
/* Reading prices and trends from table cells                          */
/* ------------------------------------------------------------------ */

const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
const CURRENCY = /₹|\$|€|£|\bRs\.?|\bINR\b|\bUSD\b|\bAED\b/i;
const PRICE_HEADER = /price|rate|₹|\$|\binr\b|\busd\b|forecast|target|range|support|resistance/i;
const CHANGE_HEADER = /change|%|gain|loss|move/i;
const NOT_A_PRICE = /%|\b(day|week|month|year|hour|hrs?|am|pm)s?\b/i;
const DATE_LABEL = /^\d{1,4}[-/\s.]|^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d/i;

function trendOf(cell: string): "up" | "down" | "flat" | null {
  const text = cell.trim();
  if (/^(bullish|positive|upward|uptrend|up|rising|higher)$/i.test(text)) return "up";
  if (/^(bearish|negative|downward|downtrend|down|falling|lower)$/i.test(text)) return "down";
  if (/^(neutral|stable|sideways|flat|unchanged|mixed)$/i.test(text)) return "flat";
  if (/^(\+|▲|↑)\s*(₹|\$|Rs\.?)?\s*\d/i.test(text)) return "up";
  if (/^(-|−|–|▼|↓)\s*(₹|\$|Rs\.?)?\s*\d/i.test(text)) return "down";
  return null;
}

/** Reads "₹1,38,000" or "₹1,38,000 – ₹1,42,000". Returns null when it is not a price. */
function readPrice(cell: string, header: string) {
  if (cell.length > 48 || NOT_A_PRICE.test(cell) || trendOf(cell)) return null;
  if (!CURRENCY.test(cell) && !PRICE_HEADER.test(header)) return null;
  const numbers = (cell.match(NUMBER) ?? []).map((value) => Number(value.replace(/,/g, "")));
  const unit = cell
    .replace(NUMBER, "")
    .replace(/\bto\b|[-–—~\s]/gi, "")
    .toLowerCase();
  const isRange = /\d\D*(?:-|–|—|\bto\b)\D*\d/i.test(cell);
  if (numbers.length === 1) return { low: numbers[0], high: numbers[0], unit };
  if (numbers.length === 2 && isRange && numbers[1] >= numbers[0]) {
    const symbol = cell.match(CURRENCY)?.[0].toLowerCase() ?? "";
    // "₹10 – ₹12" and "₹10 – 12" are the same unit.
    const once = symbol ? symbol + unit.split(symbol).join("") : unit;
    return { low: numbers[0], high: numbers[1], unit: once };
  }
  return null;
}

function getKeyFigures(blocks: Block[]): KeyFigure[] {
  for (const block of blocks) {
    if (block.type !== "table" || block.rows.length > 6) continue;
    const { headers, rows } = block;
    const changeColumn = headers.findIndex((header, i) => i > 0 && CHANGE_HEADER.test(header));

    const figures = rows.flatMap((row) => {
      const label = row[0];
      if (!label || DATE_LABEL.test(label)) return [];
      const column = headers.findIndex((header, i) => i > 0 && !!row[i] && !!readPrice(row[i], header));
      if (column < 0) return [];
      const change = changeColumn > 0 ? row[changeColumn] : "";
      return [
        {
          label,
          caption: headers[column],
          value: row[column],
          change: change && trendOf(change) ? change : null,
        },
      ];
    });
    if (figures.length >= 2) return figures.slice(0, 4);
  }
  return [];
}

/** Picks the first price column whose rows can fairly be compared on one scale. */
function getChart({ headers, rows }: TableBlock): { title: string; rows: ChartRow[] } | null {
  if (rows.length < 3 || rows.length > 12) return null;

  for (let column = 1; column < headers.length; column += 1) {
    const prices = rows.map((row) => readPrice(row[column] ?? "", headers[column]));
    if (prices.some((price) => !price)) continue;
    const valid = prices as NonNullable<(typeof prices)[number]>[];
    const min = Math.min(...valid.map((price) => price.low));
    const max = Math.max(...valid.map((price) => price.high));
    const sameUnit = valid.every((price) => price.unit === valid[0].unit);
    if (!sameUnit || min <= 0 || max === min || max / min > 1.6) continue;

    return {
      title: headers[column],
      rows: valid.map((price, i) => ({
        label: rows[i][0],
        text: rows[i][column],
        low: price.low,
        high: price.high,
      })),
    };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Display pieces                                                      */
/* ------------------------------------------------------------------ */

const TREND_STYLE = {
  up: "bg-emerald-400/15 text-emerald-200",
  down: "bg-rose-400/15 text-rose-200",
  flat: "bg-white/10 text-gray-200",
};
const TREND_ICON = { up: "▲", down: "▼", flat: "●" };

const KNOWN_LINK_NAMES: Record<string, string> = {
  "reuters.com": "Reuters",
  "bloomberg.com": "Bloomberg",
  "economictimes.indiatimes.com": "Economic Times",
  "timesofindia.indiatimes.com": "Times of India",
  "livemint.com": "Mint",
  "moneycontrol.com": "Moneycontrol",
  "business-standard.com": "Business Standard",
  "financialexpress.com": "Financial Express",
  "indianexpress.com": "The Indian Express",
  "thehindu.com": "The Hindu",
  "goodreturns.in": "GoodReturns",
  "ibjarates.com": "IBJA Rates",
  "mcxindia.com": "MCX India",
  "goldprice.org": "GoldPrice",
  "gold.org": "World Gold Council",
  "kitco.com": "Kitco",
  "cnbc.com": "CNBC",
  "cnbctv18.com": "CNBC-TV18",
  "investing.com": "Investing.com",
  "tradingeconomics.com": "Trading Economics",
  "finance.yahoo.com": "Yahoo Finance",
  "yahoo.com": "Yahoo",
  "forbes.com": "Forbes",
  "wsj.com": "WSJ",
  "ft.com": "Financial Times",
  "ndtv.com": "NDTV",
  "zeebiz.com": "Zee Business",
  "oxygold.ai": "OxyGold.ai",
};

function normalizeHref(rawUrl: string): string | null {
  const candidate = rawUrl.startsWith("www.") ? `https://${rawUrl}` : rawUrl;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.href;
  } catch {
    return null;
  }
}

function formatLinkLabel(href: string): string {
  try {
    const hostname = new URL(href).hostname.replace(/^www\./i, "").toLowerCase();
    if (KNOWN_LINK_NAMES[hostname]) return KNOWN_LINK_NAMES[hostname];
    for (const [domain, name] of Object.entries(KNOWN_LINK_NAMES)) {
      if (hostname.endsWith(`.${domain}`)) return name;
    }
    const base = hostname.replace(/\.(com|org|net|in|co\.in|co\.uk|io|ai|news|biz|gov|info)$/i, "");
    const parts = base.split(".").pop()?.split(/[-_]+/).filter(Boolean) ?? [];
    if (parts.length > 0) {
      return parts.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
    }
    return hostname;
  } catch {
    return "Source link";
  }
}

function renderLink(href: string, label: string, key: string): ReactNode {
  return (
    <a
      key={key}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={href}
      className="inline-flex items-center gap-1 break-words font-semibold text-sky-300 underline decoration-sky-400/60 underline-offset-[3px] transition-colors hover:text-sky-200 hover:decoration-sky-200 focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
    >
      <span>{label}</span>
      <ExternalLink className="h-3 w-3 shrink-0 opacity-85" aria-hidden="true" />
    </a>
  );
}

const INLINE_TOKEN = /(\[[^\]]+\]\((?:https?:\/\/|www\.)[^)\s]+\)|(?:https?:\/\/|www\.)[^\s<>]+)/gi;

function renderLinksAndText(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(INLINE_TOKEN)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      nodes.push(simplifyMarketJargon(text.slice(lastIndex, start)));
    }

    const token = match[0];
    const mdLink = token.match(/^\[([^\]]+)\]\(((?:https?:\/\/|www\.)[^)\s]+)\)$/i);

    if (mdLink) {
      const href = normalizeHref(mdLink[2]);
      const label = mdLink[1].trim();
      if (href) {
        nodes.push(renderLink(href, label || formatLinkLabel(href), `${keyPrefix}-${start}`));
      } else {
        nodes.push(token);
      }
      lastIndex = start + token.length;
    } else {
      const cleaned = token.replace(/[.,;:!?)\]]+$/, "");
      const trailing = token.slice(cleaned.length);
      const href = normalizeHref(cleaned);
      if (href) {
        nodes.push(renderLink(href, formatLinkLabel(href), `${keyPrefix}-${start}`));
        if (trailing) nodes.push(trailing);
      } else {
        nodes.push(token);
      }
      lastIndex = start + token.length;
    }
  }

  if (lastIndex < text.length) {
    nodes.push(simplifyMarketJargon(text.slice(lastIndex)));
  }

  return nodes;
}

function renderInline(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) {
      const inner = part.slice(2, -2);
      const isSideLabel = inner.trim().endsWith(":") || inner.trim().length <= 42;
      return (
        <strong
          key={index}
          className={`font-semibold ${isSideLabel ? "text-teal-300" : "text-amber-100"}`}
        >
          {renderLinksAndText(inner, `b-${index}`)}
        </strong>
      );
    }
    return <span key={index}>{renderLinksAndText(part, `t-${index}`)}</span>;
  });
}

function TrendChip({ text }: { text: string }) {
  const trend = trendOf(text);
  if (!trend) return <>{renderInline(text)}</>;
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${TREND_STYLE[trend]}`}
    >
      <span aria-hidden="true" className="text-[9px]">
        {TREND_ICON[trend]}
      </span>
      {text.replace(/^[▲▼↑↓]\s*/, "")}
    </span>
  );
}

function PriceChart({ title, rows }: { title: string; rows: ChartRow[] }) {
  const min = Math.min(...rows.map((row) => row.low));
  const max = Math.max(...rows.map((row) => row.high));
  const pad = (max - min) * 0.06;
  const position = (value: number) => ((value - min + pad) / (max - min + pad * 2)) * 100;

  return (
    <figure className="rounded-2xl border border-amber-300/15 bg-white/[0.03] p-4 sm:p-5">
      <figcaption className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-amber-200">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-300" />
        {title}
      </figcaption>
      <ul className="space-y-3.5">
        {rows.map((row, index) => {
          const left = position(row.low);
          const width = position(row.high) - left;
          return (
            <li
              key={index}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_minmax(0,11.5rem)]"
            >
              <span className="font-medium text-gray-200">{renderInline(row.label)}</span>
              <span className="text-right font-semibold tabular-nums text-white sm:order-last">
                {row.text}
              </span>
              <span
                aria-hidden="true"
                className="relative col-span-2 h-2.5 rounded-full bg-white/10 sm:col-span-1"
              >
                {width > 0 ? (
                  <span
                    className="absolute inset-y-0 min-w-3 rounded-full bg-gradient-to-r from-amber-500 to-amber-300 shadow-[0_0_10px_rgba(245,211,108,0.3)]"
                    style={{ left: `${left}%`, width: `${width}%` }}
                  />
                ) : (
                  <span
                    className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#16052e] bg-amber-300 shadow-[0_0_10px_rgba(245,211,108,0.45)]"
                    style={{ left: `${left}%` }}
                  />
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

function ReportTable({ table }: { table: TableBlock }) {
  const { headers, rows } = table;
  const chart = getChart(table);
  // With only a label and one price column, the chart already shows every value.
  if (chart && headers.length === 2) return <PriceChart title={chart.title} rows={chart.rows} />;

  const isNumeric = headers.map(
    (header, column) =>
      column > 0 &&
      rows.every((row) => {
        const cell = row[column] ?? "";
        return !cell || !!readPrice(cell, header) || !!trendOf(cell) || /^[\d,.]+\s*%?$/.test(cell);
      }),
  );

  return (
    <div className="space-y-4">
      {chart && <PriceChart title={chart.title} rows={chart.rows} />}
      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#100322]/60 [scrollbar-color:rgba(212,175,55,0.45)_transparent] [scrollbar-width:thin]">
        <table className="w-full border-collapse text-left text-[14.5px]">
          <thead className="border-b border-amber-300/20 bg-amber-300/[0.08] text-amber-200">
            <tr>
              {headers.map((header, column) => (
                <th
                  key={column}
                  scope="col"
                  className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider sm:px-5 ${
                    isNumeric[column] ? "whitespace-nowrap text-right" : ""
                  }`}
                >
                  {renderInline(header)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr
                key={rowIndex}
                className="border-t border-white/[0.07] transition-colors even:bg-white/[0.025] hover:bg-amber-300/[0.05]"
              >
                {headers.map((_, column) => (
                  <td
                    key={column}
                    className={`px-4 py-3 align-top leading-relaxed sm:px-5 ${
                      column === 0
                        ? "min-w-[8.5rem] font-semibold text-white"
                        : isNumeric[column]
                          ? "whitespace-nowrap text-right font-medium tabular-nums text-gray-100"
                          : "min-w-[9rem] text-gray-200"
                    }`}
                  >
                    <TrendChip text={row[column] ?? ""} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const DISCLAIMER_PREFIX =
  /^\s*(?:\*\*)?((?:(?:oxygold(?:\.ai)?|market|important)\s+)?(?:research\s+)?disclaimer)(?:\*\*)?\s*:\s*/i;

function splitDisclaimerParagraph(text: string): {
  before: string;
  disclaimerTitle: string;
  disclaimerBody: string;
} | null {
  const lines = text.split("\n");
  const idx = lines.findIndex((line) => DISCLAIMER_PREFIX.test(line));
  if (idx < 0) return null;

  const matched = lines[idx].match(DISCLAIMER_PREFIX);
  if (!matched) return null;

  const before = lines.slice(0, idx).join("\n").trim();
  const rest = [lines[idx].slice(matched[0].length), ...lines.slice(idx + 1)].join("\n").trim();
  return {
    before,
    disclaimerTitle: matched[1].trim(),
    disclaimerBody: rest,
  };
}

function isDisclaimerTitle(title: string | null | undefined): boolean {
  return Boolean(title && /\bdisclaimer\b/i.test(title));
}

function DisclaimerCard({ title, children }: { title?: string | null; children: ReactNode }) {
  return (
    <aside
      aria-label={title || "Disclaimer"}
      className="rounded-xl border border-amber-300/20 bg-amber-300/[0.045] px-4 py-3 text-xs leading-relaxed text-gray-300"
    >
      <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300/90">
        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{title || "Disclaimer"}</span>
      </div>
      <div className="space-y-2">{children}</div>
    </aside>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "table":
      return <ReportTable table={block} />;
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List className="space-y-3">
          {block.items.map((item, index) => (
            <li key={index} className="flex gap-3.5 text-[15.5px] leading-[1.78] text-gray-200 sm:text-base">
              {block.ordered ? (
                <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-amber-300/30 bg-amber-300/10 text-xs font-bold text-amber-200">
                  {index + 1}
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="mt-[12px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300"
                />
              )}
              <span className="min-w-0 flex-1">{renderInline(item)}</span>
            </li>
          ))}
        </List>
      );
    }
    case "facts":
      return (
        <dl className="grid gap-3 sm:grid-cols-2">
          {block.items.map((item, index) => (
            <div
              key={index}
              className="rounded-xl border border-white/10 bg-white/[0.035] px-4 py-3"
            >
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-teal-300">
                {item.label}
              </dt>
              <dd className="mt-1 text-[15px] font-semibold text-white">
                <TrendChip text={item.value} />
              </dd>
            </div>
          ))}
        </dl>
      );
    case "paragraph": {
      const disclaimer = splitDisclaimerParagraph(block.text);
      if (disclaimer) {
        return (
          <div className="space-y-4">
            {disclaimer.before && (
              <p className="max-w-[70ch] whitespace-pre-line text-[15.5px] leading-[1.82] text-gray-200/95 sm:text-base">
                {renderInline(disclaimer.before)}
              </p>
            )}
            <DisclaimerCard title={disclaimer.disclaimerTitle}>
              <p className="whitespace-pre-line">{renderInline(disclaimer.disclaimerBody)}</p>
            </DisclaimerCard>
          </div>
        );
      }
      return (
        <p className="max-w-[70ch] whitespace-pre-line text-[15.5px] leading-[1.82] text-gray-200/95 sm:text-base">
          {renderInline(block.text)}
        </p>
      );
    }
    default:
      return null;
  }
}

function isForecastTitle(title: string | null | undefined): boolean {
  return Boolean(title && /\bforecast\b/i.test(title));
}

function detectMetal(text: string): "gold" | "silver" | null {
  const cleaned = text.replace(/\boxygold(?:\.ai)?\b/gi, "").trim();
  const hasGold = /\bgold\b/i.test(cleaned);
  const hasSilver = /\bsilver\b/i.test(cleaned);
  if (hasGold && !hasSilver) return "gold";
  if (hasSilver && !hasGold) return "silver";
  if (/^\s*(?:\*\*)?gold\b/i.test(cleaned)) return "gold";
  if (/^\s*(?:\*\*)?silver\b/i.test(cleaned)) return "silver";
  return null;
}

const METAL_CARD_STYLE = {
  gold: {
    card: "border-amber-300/35 bg-gradient-to-br from-amber-400/[0.11] via-amber-400/[0.04] to-[#120426]/90 hover:border-amber-300/60",
    dot: "bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.65)]",
    badge: "border-amber-300/35 bg-amber-300/15 text-amber-200",
    label: "text-amber-200/85",
    title: "text-amber-200",
  },
  silver: {
    card: "border-slate-300/35 bg-gradient-to-br from-slate-200/[0.12] via-slate-300/[0.04] to-[#120426]/90 hover:border-slate-200/60",
    dot: "bg-slate-200 shadow-[0_0_8px_rgba(226,232,240,0.65)]",
    badge: "border-slate-200/35 bg-slate-200/15 text-slate-100",
    label: "text-slate-300",
    title: "text-slate-100",
  },
};

function ForecastTableCard({
  metal,
  headers,
  row,
}: {
  metal: "gold" | "silver";
  headers: string[];
  row: string[];
}) {
  const style = METAL_CARD_STYLE[metal];
  const title = row[0] ?? (metal === "gold" ? "Gold" : "Silver");
  const priceCol = headers.findIndex(
    (header, i) => i > 0 && Boolean(row[i]) && Boolean(readPrice(row[i], header)),
  );
  const trendCol = headers.findIndex(
    (header, i) =>
      i > 0 &&
      i !== priceCol &&
      Boolean(row[i]) &&
      (Boolean(trendOf(row[i])) || CHANGE_HEADER.test(header)),
  );
  const details = headers
    .map((header, i) => ({ header, value: row[i] ?? "", i }))
    .filter((entry) => entry.i > 0 && entry.i !== priceCol && entry.i !== trendCol && entry.value);

  return (
    <div className={`flex flex-col rounded-2xl border p-4 shadow-lg shadow-black/20 transition-colors ${style.card}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-2 text-sm font-bold ${style.title}`}>
          <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${style.dot}`} />
          {renderInline(title)}
        </span>
        {trendCol > 0 && row[trendCol] && <TrendChip text={row[trendCol]} />}
      </div>

      {priceCol > 0 && row[priceCol] && (
        <div className="mt-3">
          <p className={`text-[10px] font-semibold uppercase tracking-wider ${style.label}`}>
            {renderInline(headers[priceCol])}
          </p>
          <p className="mt-1 text-lg font-extrabold leading-tight tracking-tight tabular-nums text-white sm:text-xl">
            {renderInline(row[priceCol])}
          </p>
        </div>
      )}

      {details.length > 0 && (
        <dl className="mt-3 space-y-2 border-t border-white/10 pt-3 text-xs leading-relaxed">
          {details.map((entry) => (
            <div key={entry.i}>
              <dt className={`text-[10px] font-semibold uppercase tracking-wider ${style.label}`}>
                {renderInline(entry.header)}
              </dt>
              <dd className="mt-0.5 text-gray-200">
                <TrendChip text={entry.value} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function ForecastGroupCard({
  metal,
  items,
}: {
  metal: "gold" | "silver";
  items: { label?: string; text: string }[];
}) {
  const style = METAL_CARD_STYLE[metal];
  const heading = metal === "gold" ? "Gold" : "Silver";

  return (
    <div className={`flex flex-col rounded-2xl border p-4 shadow-lg shadow-black/20 transition-colors ${style.card}`}>
      <div className="mb-3 flex items-center gap-2 border-b border-white/10 pb-2.5">
        <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${style.dot}`} />
        <h4 className={`text-sm font-bold uppercase tracking-wider ${style.title}`}>{heading}</h4>
      </div>
      <div className="space-y-2.5 text-[13.5px] leading-relaxed text-gray-200">
        {items.map((item, idx) =>
          item.label ? (
            <div key={idx}>
              <p className={`text-[10px] font-semibold uppercase tracking-wider ${style.label}`}>
                {item.label}
              </p>
              <p className="mt-0.5 font-medium text-white">
                <TrendChip text={item.text} />
              </p>
            </div>
          ) : (
            <p key={idx} className="whitespace-pre-line">
              {renderInline(item.text)}
            </p>
          ),
        )}
      </div>
    </div>
  );
}

function ForecastSectionCard({
  metal,
  section,
}: {
  metal: "gold" | "silver";
  section: Section;
}) {
  const style = METAL_CARD_STYLE[metal];
  const heading = section.title || (metal === "gold" ? "Gold" : "Silver");

  return (
    <div className={`flex h-full min-w-0 flex-col rounded-2xl border p-4 shadow-lg shadow-black/20 transition-colors ${style.card}`}>
      <div className="mb-3 flex items-center gap-2 border-b border-white/10 pb-2.5">
        <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`} />
        <h4 className={`text-sm font-bold tracking-wide ${style.title}`}>{renderInline(heading)}</h4>
      </div>
      <div className="space-y-3 text-[13.5px] leading-relaxed text-gray-200">
        {section.blocks.map((block, blockIndex) => {
          if (block.type === "paragraph") {
            const disclaimer = splitDisclaimerParagraph(block.text);
            if (disclaimer) {
              return (
                <div key={blockIndex} className="space-y-2">
                  {disclaimer.before && <p className="whitespace-pre-line">{renderInline(disclaimer.before)}</p>}
                  <DisclaimerCard title={disclaimer.disclaimerTitle}>
                    <p className="whitespace-pre-line">{renderInline(disclaimer.disclaimerBody)}</p>
                  </DisclaimerCard>
                </div>
              );
            }
            return (
              <p key={blockIndex} className="whitespace-pre-line">
                {renderInline(block.text)}
              </p>
            );
          }
          if (block.type === "list") {
            const List = block.ordered ? "ol" : "ul";
            return (
              <List key={blockIndex} className="space-y-2">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="flex gap-2.5">
                    {block.ordered ? (
                      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${style.badge}`}>
                        {itemIdx + 1}
                      </span>
                    ) : (
                      <span aria-hidden="true" className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
                    )}
                    <span className="min-w-0 flex-1">{renderInline(item)}</span>
                  </li>
                ))}
              </List>
            );
          }
          if (block.type === "facts") {
            return (
              <dl key={blockIndex} className="space-y-2">
                {block.items.map((item, itemIdx) => (
                  <div key={itemIdx} className="rounded-xl border border-white/10 bg-black/20 px-3 py-2">
                    <dt className={`text-[10px] font-semibold uppercase tracking-wider ${style.label}`}>
                      {item.label}
                    </dt>
                    <dd className="mt-0.5 text-[13.5px] font-semibold text-white">
                      <TrendChip text={item.value} />
                    </dd>
                  </div>
                ))}
              </dl>
            );
          }
          return <BlockView key={blockIndex} block={block} />;
        })}
      </div>
    </div>
  );
}

const SHARED_FORECAST_NOTE = /\b(conditional scenario|not guaranteed|for education|not a financial advisor)\b/i;

function detectMetalByUnit(text: string): "gold" | "silver" | null {
  if (/(\bper\s+10\s*g\b|₹\s*\/\s*10\s*g\b|\b\/10g\b)/i.test(text)) return "gold";
  if (/(\bper\s+kg\b|₹\s*\/\s*kg\b|\b\/kg\b)/i.test(text)) return "silver";
  return null;
}

type MetalCardData = {
  title: string | null;
  trend: string | null;
  range: string | null;
  subtitle: string | null;
  facts: { label: string; value: string }[];
  extra: Block[];
};

function emptyMetalCard(): MetalCardData {
  return { title: null, trend: null, range: null, subtitle: null, facts: [], extra: [] };
}

function ForecastRichCard({
  metal,
  data,
}: {
  metal: "gold" | "silver";
  data: MetalCardData;
}) {
  const style = METAL_CARD_STYLE[metal];
  const heading = data.title || (metal === "gold" ? "Gold" : "Silver");

  return (
    <div className={`flex h-full min-w-0 flex-col rounded-2xl border p-4 shadow-lg shadow-black/20 transition-colors sm:p-5 ${style.card}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${style.dot}`} />
          <h4 className={`truncate text-sm font-bold tracking-wide sm:text-[15px] ${style.title}`}>
            {renderInline(heading)}
          </h4>
        </div>
        {data.trend && <TrendChip text={data.trend} />}
      </div>

      {data.range && (
        <div className="mt-3.5">
          <p className="text-lg font-extrabold leading-tight tracking-tight tabular-nums text-white sm:text-xl">
            {renderInline(data.range)}
          </p>
          {data.subtitle && (
            <p className="mt-1 text-xs leading-relaxed text-gray-300">
              {renderInline(data.subtitle)}
            </p>
          )}
        </div>
      )}

      {data.facts.length > 0 && (
        <dl className="mt-4 grid grid-cols-1 gap-2 border-t border-white/10 pt-3.5 min-[420px]:grid-cols-2">
          {data.facts.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-white/10 bg-black/20 px-3 py-2"
            >
              <dt className={`text-[10px] font-semibold uppercase tracking-wider ${style.label}`}>
                {item.label}
              </dt>
              <dd className="mt-0.5 text-[13px] font-semibold tabular-nums text-white">
                <TrendChip text={item.value} />
              </dd>
            </div>
          ))}
        </dl>
      )}

      {data.extra.length > 0 && (
        <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-gray-200">
          {data.extra.map((block, idx) =>
            block.type === "paragraph" ? (
              <p key={idx} className="whitespace-pre-line">
                {renderInline(block.text)}
              </p>
            ) : (
              <BlockView key={idx} block={block} />
            ),
          )}
        </div>
      )}
    </div>
  );
}

function isForecastSubSection(section: Section): boolean {
  if (!section.title) return true;
  if (/^\d+[.)]\s+/.test(section.title)) return false;
  if (isDisclaimerTitle(section.title)) return false;
  if (detectMetal(section.title)) return true;
  if (trendOf(section.title)) return true;
  if (detectMetalByUnit(section.title)) return true;
  const hasForecastContent = section.blocks.some((block) => {
    if (block.type === "facts") {
      return block.items.some((item) =>
        /\b(trigger|objective|support|resistance|invalidation|confidence|target|range)\b/i.test(item.label),
      );
    }
    if (block.type === "paragraph") {
      return Boolean(detectMetalByUnit(block.text)) || /\bscenario range\b/i.test(block.text);
    }
    return false;
  });
  return hasForecastContent;
}

function parseForecastTokens(
  tokens: (
    | { kind: "line"; text: string }
    | { kind: "block"; block: Block }
  )[],
): { gold: MetalCardData; silver: MetalCardData; notes: Block[]; hasBoth: boolean } {
  const gold = emptyMetalCard();
  const silver = emptyMetalCard();
  const notes: Block[] = [];
  let activeMetal: "gold" | "silver" | null = null;
  let pendingTrend: string | null = null;
  let sawGoldHeader = false;
  let sawSilverHeader = false;

  const targetCard = (metal: "gold" | "silver") => (metal === "gold" ? gold : silver);

  const flushPendingTrend = (metal: "gold" | "silver" | null) => {
    if (!pendingTrend || !metal) return;
    const card = targetCard(metal);
    if (!card.trend) card.trend = pendingTrend;
    pendingTrend = null;
  };

  const pushLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line) return;

    if (SHARED_FORECAST_NOTE.test(line) || DISCLAIMER_PREFIX.test(line)) {
      flushPendingTrend(activeMetal);
      notes.push({ type: "paragraph", text: line });
      activeMetal = null;
      return;
    }

    // Check if this line is a metal/contract header (e.g. "Gold — 05-Feb-2027" or "Silver").
    const bare = line.replace(/\*\*/g, "").trim();
    const metalHeader = detectMetal(bare);
    if (metalHeader && bare.length <= 48 && !/₹|\d{1,3},\d{2,3}/.test(bare)) {
      flushPendingTrend(activeMetal);
      activeMetal = metalHeader;
      const card = targetCard(metalHeader);
      if (metalHeader === "gold") sawGoldHeader = true;
      else sawSilverHeader = true;
      // Prefer the more descriptive title (e.g. "Gold — 05-Feb-2027" over plain "Gold").
      if (!card.title || bare.length > card.title.length) {
        card.title = bare;
      }
      return;
    }

    // Hold a standalone trend label until the following range/unit line confirms which metal owns it.
    if (trendOf(bare) && bare.length <= 24) {
      flushPendingTrend(activeMetal);
      pendingTrend = bare;
      return;
    }

    // Unit hint overrides sticky metal when headers were grouped separately before data.
    const unitMetal = detectMetalByUnit(bare);
    if (unitMetal) {
      activeMetal = unitMetal;
    }

    const metal = activeMetal;
    if (!metal) {
      notes.push({ type: "paragraph", text: line });
      return;
    }

    flushPendingTrend(metal);
    const card = targetCard(metal);

    if (!card.range && /₹|\$|\bper\s+(10\s*g|kg)\b/i.test(bare) && bare.length <= 64) {
      card.range = bare;
    } else if (!card.subtitle && /\bscenario range\b/i.test(bare)) {
      card.subtitle = bare;
    } else {
      card.extra.push({ type: "paragraph", text: line });
    }
  };

  for (const token of tokens) {
    if (token.kind === "line") {
      pushLine(token.text);
      continue;
    }

    const { block } = token;
    if (block.type === "paragraph") {
      if (splitDisclaimerParagraph(block.text)) {
        notes.push(block);
        activeMetal = null;
        continue;
      }
      const lines = block.text.split("\n").filter((l) => l.trim());
      // If a single line is a shared footer note, put it in notes.
      for (const line of lines) {
        pushLine(line);
      }
    } else if (block.type === "facts") {
      const metal = activeMetal;
      if (metal) {
        targetCard(metal).facts.push(...block.items);
      } else {
        notes.push(block);
      }
    } else if (block.type === "list") {
      const metal = activeMetal;
      if (metal) {
        targetCard(metal).extra.push(block);
      } else {
        notes.push(block);
      }
    } else {
      notes.push(block);
    }
  }

  flushPendingTrend(activeMetal);

  const hasGoldData = Boolean(gold.range || gold.facts.length > 0 || gold.extra.length > 0 || sawGoldHeader);
  const hasSilverData = Boolean(silver.range || silver.facts.length > 0 || silver.extra.length > 0 || sawSilverHeader);
  return { gold, silver, notes, hasBoth: hasGoldData && hasSilverData };
}

function ForecastBlocks({ blocks }: { blocks: Block[] }) {
  // 1) If there is a forecast table containing both Gold and Silver rows, show them side by side.
  const tableIndex = blocks.findIndex((block) => {
    if (block.type !== "table") return false;
    const metals = block.rows.map((row) => detectMetal(row[0] ?? ""));
    return metals.includes("gold") && metals.includes("silver");
  });

  if (tableIndex >= 0) {
    const table = blocks[tableIndex] as TableBlock;
    const metalRows = table.rows
      .map((row) => ({ row, metal: detectMetal(row[0] ?? "") }))
      .filter((entry): entry is { row: string[]; metal: "gold" | "silver" } => Boolean(entry.metal));
    const extraRows = table.rows.filter((row) => !detectMetal(row[0] ?? ""));

    // Order Gold first, Silver second so layout is always consistent.
    const orderedMetalRows = [
      ...metalRows.filter((entry) => entry.metal === "gold"),
      ...metalRows.filter((entry) => entry.metal === "silver"),
    ];

    return (
      <div className="space-y-4">
        {blocks.slice(0, tableIndex).map((block, i) => (
          <BlockView key={`pre-${i}`} block={block} />
        ))}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {orderedMetalRows.map((entry, i) => (
            <ForecastTableCard key={i} metal={entry.metal} headers={table.headers} row={entry.row} />
          ))}
        </div>

        {extraRows.length > 0 && (
          <ReportTable table={{ type: "table", headers: table.headers, rows: extraRows }} />
        )}

        {blocks.slice(tableIndex + 1).map((block, i) => (
          <BlockView key={`post-${i}`} block={block} />
        ))}
      </div>
    );
  }

  // 2) Smart sticky grouping: handles headers + ranges + facts + unit tags (per 10g vs per kg).
  const parsed = parseForecastTokens(blocks.map((block) => ({ kind: "block" as const, block })));
  if (parsed.hasBoth) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ForecastRichCard metal="gold" data={parsed.gold} />
          <ForecastRichCard metal="silver" data={parsed.silver} />
        </div>
        {parsed.notes.map((block, i) => (
          <BlockView key={i} block={block} />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {blocks.map((block, blockIndex) => (
        <BlockView key={blockIndex} block={block} />
      ))}
    </div>
  );
}

function KeyFigures({ figures }: { figures: KeyFigure[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12.5rem),1fr))] gap-3.5">
      {figures.map((figure, index) => (
        <div
          key={index}
          className="rounded-2xl border border-amber-300/20 bg-white/[0.035] p-4 transition-colors hover:border-amber-300/40"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/85">
            {renderInline(figure.label)}
          </p>
          <p className="mt-2 text-xl font-bold leading-tight tracking-tight tabular-nums text-white sm:text-2xl">
            {figure.value}
          </p>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2 text-xs text-gray-300">
            <span>{renderInline(figure.caption)}</span>
            {figure.change && <TrendChip text={figure.change} />}
          </div>
        </div>
      ))}
    </div>
  );
}

function ReportImage({ report, onFail }: { report: GoldReport; onFail?: () => void }) {
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  if (!report.imageUrl || failed) return null;

  return (
    <>
      <div className="flex items-center justify-center border-b border-white/10 bg-[#0d021d] p-3 sm:p-4 lg:h-full lg:min-h-0 lg:border-b-0 lg:border-r lg:border-white/10">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label="Open full-size report image"
          className="group relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl bg-[#090115] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <img
            src={report.imageUrl}
            alt={report.title}
            onError={() => {
              setFailed(true);
              onFail?.();
            }}
            className="max-h-[60vh] w-full object-contain transition-transform duration-300 group-hover:scale-[1.015] lg:h-full lg:max-h-full"
          />
          <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#16052e]/85 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors group-hover:border-amber-300/50 group-hover:text-amber-200">
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            View full size
          </span>
        </button>
      </div>

      {expanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={report.title}
          onClick={() => setExpanded(false)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm sm:p-8"
        >
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label="Close full-size image"
            className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-[#16052e]/90 text-white transition-colors hover:border-amber-300/60 hover:text-amber-200"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={report.imageUrl}
            alt={report.title}
            onClick={(event) => event.stopPropagation()}
            className="max-h-[90vh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  );
}

function ReportView({ report }: { report: GoldReport }) {
  const [imageFailed, setImageFailed] = useState(false);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setImageFailed(false);
    contentScrollRef.current?.scrollTo({ top: 0 });
  }, [report.id]);

  const { sections, figures } = useMemo(() => {
    const blocks = parseBlocks(report.reportContent);
    return { sections: toSections(blocks), figures: getKeyFigures(blocks) };
  }, [report.reportContent]);

  const hasImage = Boolean(report.imageUrl) && !imageFailed;
  const readTime = useMemo(() => estimateReadTime(report.reportContent), [report.reportContent]);
  const sectionLinks = useMemo(
    () =>
      sections
        .map((section, index) => ({
          id: `insight-section-${report.id}-${index}`,
          title: section.title,
          hasContent: section.blocks.length > 0,
        }))
        .filter((item): item is { id: string; title: string; hasContent: boolean } =>
          Boolean(item.title && item.hasContent && !isDisclaimerTitle(item.title)),
        ),
    [sections, report.id],
  );

  const jumpToSection = (id: string) => {
    const element = document.getElementById(id);
    if (!element) return;
    const container = contentScrollRef.current;
    if (container && container.scrollHeight > container.clientHeight) {
      const containerTop = container.getBoundingClientRect().top;
      const targetTop = element.getBoundingClientRect().top;
      container.scrollTo({
        top: container.scrollTop + (targetTop - containerTop) - 16,
        behavior: "smooth",
      });
    } else {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  let contentSectionNumber = 0;

  return (
    <article
      className={`gi-rise min-w-0 overflow-hidden rounded-3xl border border-amber-300/20 bg-[#16052e]/85 shadow-2xl shadow-black/30 ${
        hasImage
          ? "lg:grid lg:h-[calc(100vh-11.5rem)] lg:min-h-[520px] lg:max-h-[780px] lg:grid-cols-[minmax(0,4.5fr)_minmax(0,7.5fr)]"
          : "mx-auto w-full max-w-4xl"
      }`}
    >
      {/* Left-Side Image */}
      {hasImage && <ReportImage report={report} onFail={() => setImageFailed(true)} />}

      {/* Right-Side Scrollable Content */}
      <div
        ref={contentScrollRef}
        className={`min-w-0 ${
          hasImage
            ? "lg:h-full lg:min-h-0 lg:overflow-y-auto lg:[scrollbar-color:rgba(212,175,55,0.55)_transparent] lg:[scrollbar-width:thin]"
            : ""
        }`}
      >
        {/* Blog Article Header */}
        <header className="px-5 pt-6 pb-6 sm:px-8 sm:pt-8 sm:pb-7">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-300/10 px-2.5 py-1 text-amber-200">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Market Research
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <time dateTime={report.reportDate}>{formatReportDate(report.reportDate)}</time>
            </span>
            <span className="inline-flex items-center gap-1.5 text-gray-300">
              <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {readTime}
            </span>
          </div>

          <h2 className="mt-5 text-balance text-2xl font-extrabold leading-[1.2] tracking-tight text-white sm:text-3xl">
            {report.title}
          </h2>

          {report.summary && (
            <p className="mt-4 max-w-[68ch] border-l-2 border-amber-300/60 pl-4 text-base leading-[1.72] text-gray-200/95 sm:text-[17px]">
              {renderInline(report.summary)}
            </p>
          )}

          {figures.length > 0 && (
            <div className="mt-7 space-y-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-300">
                Key Snapshot
              </p>
              <KeyFigures figures={figures} />
            </div>
          )}

          {sectionLinks.length >= 2 && (
            <nav
              aria-label="In this insight"
              className="mt-7 rounded-2xl border border-amber-300/15 bg-amber-300/[0.04] p-4"
            >
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-300/90">
                Jump to section
              </p>
              <div className="flex flex-wrap gap-2">
                {sectionLinks.map((link) => (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => jumpToSection(link.id)}
                    className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-left text-xs font-medium text-amber-100 transition-colors hover:border-amber-300/50 hover:bg-amber-300/15 hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                  >
                    {link.title}
                  </button>
                ))}
              </div>
            </nav>
          )}
        </header>

        {/* Seamless Article Body */}
        <div className="px-5 pb-8 sm:px-8 sm:pb-10">
          {(() => {
            const rendered: ReactNode[] = [];
            let i = 0;

            while (i < sections.length) {
              const section = sections[i];
              const sectionId = `insight-section-${report.id}-${i}`;

              // Case 1: A forecast section that collects all following Gold/Silver/Sideways sub-sections!
              if (isForecastTitle(section.title)) {
                let end = i + 1;
                while (end < sections.length && isForecastSubSection(sections[end])) {
                  end += 1;
                }

                if (end > i + 1) {
                  const tokens: (
                    | { kind: "line"; text: string }
                    | { kind: "block"; block: Block }
                  )[] = [];

                  for (const block of section.blocks) {
                    tokens.push({ kind: "block", block });
                  }
                  for (let k = i + 1; k < end; k += 1) {
                    const sub = sections[k];
                    if (sub.title) tokens.push({ kind: "line", text: sub.title });
                    for (const block of sub.blocks) {
                      tokens.push({ kind: "block", block });
                    }
                  }

                  const parsed = parseForecastTokens(tokens);
                  if (parsed.hasBoth) {
                    contentSectionNumber += 1;
                    const displayNumber = String(contentSectionNumber).padStart(2, "0");

                    rendered.push(
                      <section
                        key={i}
                        id={sectionId}
                        className="mt-8 scroll-mt-24 border-t border-white/10 pt-7 first:mt-0"
                      >
                        {section.title && (
                          <div className="mb-5 flex items-center gap-3 rounded-r-xl border-l-4 border-amber-400 bg-amber-400/[0.09] px-4 py-2.5">
                            <span
                              aria-hidden="true"
                              className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-amber-400/20 px-1.5 font-mono text-xs font-bold text-amber-200"
                            >
                              {displayNumber}
                            </span>
                            <h3 className="text-balance text-lg font-bold leading-snug text-amber-300 sm:text-xl">
                              {renderInline(section.title)}
                            </h3>
                          </div>
                        )}

                        <div className="space-y-4">
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <ForecastRichCard metal="gold" data={parsed.gold} />
                            <ForecastRichCard metal="silver" data={parsed.silver} />
                          </div>
                          {parsed.notes.map((block, noteIdx) => (
                            <div key={noteIdx} className="text-xs leading-relaxed text-gray-400">
                              <BlockView block={block} />
                            </div>
                          ))}
                        </div>
                      </section>,
                    );

                    i = end;
                    continue;
                  }
                }
              }

              // Case 2: Any two consecutive standalone Gold and Silver sections (even without a wrapper heading).
              const next1 = sections[i + 1];
              const next1Metal = next1?.title && next1.blocks.length > 0 ? detectMetal(next1.title) : null;
              const curMetal = section.title && section.blocks.length > 0 ? detectMetal(section.title) : null;
              if (curMetal && next1Metal && curMetal !== next1Metal && next1) {
                const goldSection = curMetal === "gold" ? section : next1;
                const silverSection = curMetal === "silver" ? section : next1;

                rendered.push(
                  <div
                    key={i}
                    id={sectionId}
                    className="mt-6 grid scroll-mt-24 grid-cols-1 gap-4 first:mt-0 sm:grid-cols-2"
                  >
                    <ForecastSectionCard metal="gold" section={goldSection} />
                    <ForecastSectionCard metal="silver" section={silverSection} />
                  </div>,
                );

                i += 2;
                continue;
              }

              if (section.blocks.length === 0) {
                rendered.push(
                  <div key={i} className="mt-8 border-t border-amber-300/25 pt-7 first:mt-0">
                    <h3 className="inline-flex items-center gap-2.5 border-b-2 border-amber-400/70 pb-1.5 text-xl font-extrabold tracking-tight text-amber-300 sm:text-2xl">
                      <span>{section.title}</span>
                    </h3>
                  </div>,
                );
                i += 1;
                continue;
              }

              if (isDisclaimerTitle(section.title)) {
                rendered.push(
                  <div key={i} className="mt-7 border-t border-white/10 pt-5">
                    <DisclaimerCard title={section.title}>
                      {section.blocks.map((block, blockIndex) =>
                        block.type === "paragraph" ? (
                          <p key={blockIndex} className="whitespace-pre-line">
                            {renderInline(block.text.replace(DISCLAIMER_PREFIX, ""))}
                          </p>
                        ) : block.type === "list" ? (
                          <ul key={blockIndex} className="space-y-1.5 pl-4 list-disc marker:text-amber-300/70">
                            {block.items.map((item, itemIndex) => (
                              <li key={itemIndex}>{renderInline(item)}</li>
                            ))}
                          </ul>
                        ) : (
                          <BlockView key={blockIndex} block={block} />
                        ),
                      )}
                    </DisclaimerCard>
                  </div>,
                );
                i += 1;
                continue;
              }

              contentSectionNumber += 1;
              const displayNumber = String(contentSectionNumber).padStart(2, "0");

              rendered.push(
                <section
                  key={i}
                  id={sectionId}
                  className="mt-8 scroll-mt-24 border-t border-white/10 pt-7 first:mt-0"
                >
                  {section.title && (
                    <div className="mb-5 flex items-center gap-3 rounded-r-xl border-l-4 border-amber-400 bg-amber-400/[0.09] px-4 py-2.5">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md bg-amber-400/20 px-1.5 font-mono text-xs font-bold text-amber-200"
                      >
                        {displayNumber}
                      </span>
                      <h3 className="text-balance text-lg font-bold leading-snug text-amber-300 sm:text-xl">
                        {renderInline(section.title)}
                      </h3>
                    </div>
                  )}
                  {isForecastTitle(section.title) ? (
                    <ForecastBlocks blocks={section.blocks} />
                  ) : (
                    <div className="space-y-5">
                      {section.blocks.map((block, blockIndex) => (
                        <BlockView key={blockIndex} block={block} />
                      ))}
                    </div>
                  )}
                </section>,
              );
              i += 1;
            }

            return rendered;
          })()}
        </div>
      </div>
    </article>
  );
}

function ReportCardMedia({ report, isLatest }: { report: GoldReport; isLatest: boolean }) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(report.imageUrl) && !failed;

  return (
    <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-white/10 bg-[#120426]">
      {showImage ? (
        <>
          <img
            src={report.imageUrl!}
            alt={report.title}
            loading="lazy"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover object-top transition-transform duration-500 ease-out motion-safe:group-hover:scale-105"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#16052e]/90 via-[#16052e]/30 to-transparent"
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center"
          style={{
            background:
              "radial-gradient(240px 120px at 80% 15%, rgba(212, 175, 55, 0.24) 0%, transparent 70%), radial-gradient(240px 140px at 15% 85%, rgba(91, 46, 255, 0.3) 0%, transparent 70%), linear-gradient(135deg, #210847 0%, #16052e 100%)",
          }}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-300/30 bg-amber-300/10 text-amber-300 shadow-lg shadow-black/20">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-200/80">
            OxyGold Insight
          </span>
        </div>
      )}

      {isLatest && (
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-[#16052e]/85 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-200 backdrop-blur-sm">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-300" />
          Latest
        </span>
      )}
    </div>
  );
}

function ReportCard({
  report,
  index,
  onSelect,
}: {
  report: GoldReport;
  index: number;
  onSelect: (id: number) => void;
}) {
  const excerpt = useMemo(() => getCardExcerpt(report), [report]);
  const readTime = useMemo(() => estimateReadTime(report.reportContent), [report.reportContent]);

  return (
    <button
      type="button"
      onClick={() => onSelect(report.id)}
      className="gi-rise group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#16052e]/75 text-left shadow-lg shadow-black/20 transition-all duration-300 hover:-translate-y-1 hover:border-amber-300/45 hover:shadow-xl hover:shadow-black/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
      style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
    >
      <ReportCardMedia report={report} isLatest={index === 0} />

      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
            <time dateTime={report.reportDate}>{formatReportDate(report.reportDate)}</time>
          </span>
          <span className="inline-flex items-center gap-1 text-gray-400">
            <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
            {readTime}
          </span>
        </div>

        <h2 className="mt-2 line-clamp-2 text-base font-bold leading-snug text-white transition-colors group-hover:text-amber-200 sm:text-[17px]">
          {report.title}
        </h2>

        {excerpt && (
          <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-gray-300">{excerpt}</p>
        )}

        <div className="mt-auto flex items-center justify-between border-t border-white/10 pt-3 text-[13px] font-semibold text-amber-300">
          <span>Review insights</span>
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
            aria-hidden="true"
          />
        </div>
      </div>
    </button>
  );
}

function ReportGrid({
  reports,
  onSelect,
}: {
  reports: GoldReport[];
  onSelect: (id: number) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {reports.map((report, index) => (
        <ReportCard key={report.id} report={report} index={index} onSelect={onSelect} />
      ))}
    </div>
  );
}

function ReportPreview({
  report,
  index,
  total,
  onBack,
}: {
  report: GoldReport;
  index: number;
  total: number;
  onBack: () => void;
}) {
  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-[#16052e]/80 px-4 py-2 text-sm font-semibold text-amber-200 transition-colors hover:border-amber-300/60 hover:bg-amber-300/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to all insights
        </button>

        {total > 1 && (
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-gray-300">
            Insight {index + 1} of {total}
          </span>
        )}
      </div>

      <ReportView report={report} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function GoldInsights() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [reports, setReports] = useState<GoldReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const selectedIdParam = searchParams.get("report");
  const selectedId = selectedIdParam && /^\d+$/.test(selectedIdParam) ? Number(selectedIdParam) : null;
  const selectedIndex = useMemo(
    () => (selectedId === null ? -1 : reports.findIndex((report) => report.id === selectedId)),
    [reports, selectedId],
  );
  const selectedReport = selectedIndex >= 0 ? reports[selectedIndex] : null;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const handleSelectReport = (id: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("report", String(id));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBackToGrid = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("report");
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  useEffect(() => {
    const controller = new AbortController();

    async function loadReports() {
      setLoading(true);
      setError(null);

      try {
        const tokenManager = TokenManager.getInstance();
        const accessToken = tokenManager.isLoggedIn()
          ? await tokenManager.getValidAccessToken()
          : null;
        const response = await fetch(PUBLISHED_REPORTS_URL, {
          headers: {
            Accept: "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`Gold Insights could not be loaded (HTTP ${response.status}).`);
        }

        const payload: unknown = await response.json();
        setReports(parseReportsResponse(payload));
      } catch (loadError) {
        if (loadError instanceof Error && loadError.name === "AbortError") return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Gold Insights could not be loaded. Please try again.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadReports();
    return () => controller.abort();
  }, [retryCount]);

  const showReports = !loading && !error && reports.length > 0;

  return (
    <div
      className="min-h-screen w-full text-white flex flex-col"
      style={{
        background:
          "radial-gradient(1100px 600px at 15% 5%, rgba(91, 46, 255, 0.22) 0%, transparent 60%), radial-gradient(900px 520px at 88% 12%, rgba(212, 175, 55, 0.14) 0%, transparent 58%), linear-gradient(180deg, #1b063b 0%, #2B0A59 45%, #16052e 100%)",
      }}
    >
      <style>{`
        @keyframes gi-rise {
          from { opacity: 0; transform: perspective(1000px) translateY(18px) rotateX(-8deg); }
        }
        @keyframes gi-shimmer {
          from { background-position: 200% 0; }
          to { background-position: -200% 0; }
        }
        @keyframes gi-spin {
          to { transform: rotate(360deg); }
        }
        @media (prefers-reduced-motion: no-preference) {
          .gi-rise { animation: gi-rise 0.55s cubic-bezier(0.2, 0.7, 0.2, 1) backwards; }
          .gi-shimmer {
            background: linear-gradient(100deg, rgba(255,255,255,0.04) 20%, rgba(245,211,108,0.16) 45%, rgba(255,255,255,0.04) 70%);
            background-size: 200% 100%;
            animation: gi-shimmer 1.8s ease-in-out infinite;
          }
          .gi-spinner { animation: gi-spin 1s linear infinite; }
        }
        @media (prefers-reduced-motion: reduce) {
          .gi-shimmer { background: rgba(255,255,255,0.06); }
        }
      `}</style>

      <LandingHeader />
      <main className="flex-1 px-4 pb-16 pt-[112px] sm:px-6 lg:px-8 lg:pt-[84px]">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 lg:gap-3">
          <div className="flex shrink-0 flex-col gap-4 border-b border-amber-300/20 pb-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8 lg:pb-3">
            <header className="min-w-0">
              <p className="text-sm font-semibold text-amber-300 lg:hidden">OXYGOLD.AI · Market Research</p>
              <h1 className="mt-1 text-3xl font-extrabold tracking-tight lg:mt-0 lg:text-2xl">
                Gold & Silver Insights
              </h1>
              <p className="mt-1.5 text-base leading-relaxed text-gray-300 lg:text-sm">
                Daily gold and silver market research, price comparisons, and forecasts.
              </p>
            </header>
            {showReports && !selectedReport && (
              <span className="shrink-0 self-start rounded-full border border-amber-300/25 bg-amber-300/[0.08] px-3 py-1 text-xs font-semibold text-amber-200 lg:self-auto">
                {reports.length} {reports.length === 1 ? "insight" : "insights"}
              </span>
            )}
          </div>

          {loading && (
            <div role="status" aria-live="polite" className="space-y-5">
              <div className="flex items-center gap-4 rounded-2xl border border-amber-300/15 bg-[#16052e]/70 px-5 py-4">
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-amber-300/25 bg-amber-300/[0.08]">
                  <span className="gi-spinner absolute inset-1 rounded-full border-2 border-transparent border-t-amber-300" />
                  <span className="h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_14px_rgba(245,211,108,0.8)]" />
                </span>
                <div>
                  <p className="font-semibold text-white">Preparing today&apos;s insights</p>
                  <p className="mt-0.5 text-sm text-gray-400">Fetching the latest gold and silver market reports…</p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2].map((card) => (
                  <div
                    key={card}
                    className="overflow-hidden rounded-2xl border border-white/10 bg-[#16052e]/70 shadow-lg shadow-black/20"
                  >
                    <div className="gi-shimmer aspect-[16/9] w-full" />
                    <div className="space-y-2.5 p-4">
                      <div className="gi-shimmer h-2.5 w-28 rounded-full" />
                      <div className="gi-shimmer h-4 w-full rounded-lg" />
                      <div className="gi-shimmer h-4 w-3/4 rounded-lg" />
                      <div className="gi-shimmer h-2.5 w-full rounded-full" />
                      <div className="gi-shimmer h-2.5 w-5/6 rounded-full" />
                      <div className="pt-2">
                        <div className="gi-shimmer h-3 w-20 rounded-full" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && error && (
            <div role="alert" className="rounded-3xl border border-red-300/20 bg-red-950/30 p-6">
              <p className="font-semibold text-red-200">{error}</p>
              <button
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
                className="mt-4 rounded-xl border border-amber-300/40 px-4 py-2 text-sm font-semibold text-amber-200 transition-colors hover:bg-amber-300/10"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !error && reports.length === 0 && (
            <div className="rounded-3xl border border-white/10 bg-[#16052e]/70 p-8 text-gray-200 shadow-sm">
              No published insights are available right now. Please check back soon.
            </div>
          )}

          {showReports && (
            selectedReport ? (
              <ReportPreview
                report={selectedReport}
                index={selectedIndex}
                total={reports.length}
                onBack={handleBackToGrid}
              />
            ) : (
              <ReportGrid reports={reports} onSelect={handleSelectReport} />
            )
          )}
        </div>
      </main>
      <OxyGoldFooter />
    </div>
  );
}