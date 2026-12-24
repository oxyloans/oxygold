import { useEffect, useMemo, useState, type ReactNode } from "react";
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

function renderInline(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    /^\*\*[^*]+\*\*$/.test(part) ? (
      <strong key={index} className="font-semibold text-white">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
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
    <figure className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:p-5">
      <figcaption className="mb-4 text-sm font-semibold text-white">{title}</figcaption>
      <ul className="space-y-3">
        {rows.map((row, index) => {
          const left = position(row.low);
          const width = position(row.high) - left;
          return (
            <li
              key={index}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[minmax(0,8rem)_minmax(0,1fr)_minmax(0,11rem)]"
            >
              <span className="text-gray-300">{renderInline(row.label)}</span>
              <span className="text-right font-semibold tabular-nums text-white sm:order-last">
                {row.text}
              </span>
              <span
                aria-hidden="true"
                className="relative col-span-2 h-3 rounded-full bg-white/10 sm:col-span-1"
              >
                {width > 0 ? (
                  <span
                    className="absolute inset-y-0 min-w-3 rounded-full bg-[#d4af37]"
                    style={{ left: `${left}%`, width: `${width}%` }}
                  />
                ) : (
                  <span
                    className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#16052e] bg-[#d4af37] shadow"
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
      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="bg-amber-400/10 text-amber-200">
            <tr>
              {headers.map((header, column) => (
                <th
                  key={column}
                  scope="col"
                  className={`px-4 py-3 font-semibold ${isNumeric[column] ? "whitespace-nowrap text-right" : ""}`}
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
                className="border-t border-white/10 transition-colors even:bg-white/[0.03] hover:bg-white/[0.06]"
              >
                {headers.map((_, column) => (
                  <td
                    key={column}
                    className={`px-4 py-3 align-top leading-relaxed ${
                      column === 0
                        ? "min-w-[8rem] font-semibold text-white"
                        : isNumeric[column]
                          ? "whitespace-nowrap text-right tabular-nums text-gray-200"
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

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "table":
      return <ReportTable table={block} />;
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      return (
        <List className="space-y-3">
          {block.items.map((item, index) => (
            <li key={index} className="flex gap-3 leading-7 text-gray-200">
              {block.ordered ? (
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-400/10 text-xs font-bold text-amber-300">
                  {index + 1}
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="mt-[11px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#d4af37]"
                />
              )}
              <span className="min-w-0">{renderInline(item)}</span>
            </li>
          ))}
        </List>
      );
    }
    case "facts":
      return (
        <dl className="grid gap-3 sm:grid-cols-2">
          {block.items.map((item, index) => (
            <div key={index} className="rounded-2xl bg-white/[0.04] px-4 py-3">
              <dt className="text-sm text-gray-300">{item.label}</dt>
              <dd className="mt-1 font-semibold text-white">
                <TrendChip text={item.value} />
              </dd>
            </div>
          ))}
        </dl>
      );
    case "paragraph":
      return (
        <p className="max-w-[72ch] whitespace-pre-line leading-7 text-gray-200">{renderInline(block.text)}</p>
      );
    default:
      return null;
  }
}

function KeyFigures({ figures }: { figures: KeyFigure[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-4 [perspective:1000px]">
      {figures.map((figure, index) => (
        <div
          key={index}
          className="gi-rise rounded-2xl border border-white/10 bg-[#16052e]/70 p-5 shadow-sm transition duration-300 hover:border-amber-300/40 motion-safe:hover:[transform:translateY(-4px)_rotateX(5deg)_rotateY(-4deg)]"
          style={{ animationDelay: `${index * 70}ms` }}
        >
          <p className="font-semibold text-white">{renderInline(figure.label)}</p>
          <p className="mt-3 text-2xl font-bold leading-tight tracking-tight text-white">{figure.value}</p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-gray-300">
            <span>{renderInline(figure.caption)}</span>
            {figure.change && <TrendChip text={figure.change} />}
          </div>
        </div>
      ))}
    </div>
  );
}

function ReportImage({ report, className }: { report: GoldReport; className: string }) {
  const [failed, setFailed] = useState(false);
  if (!report.imageUrl || failed) return null;
  return (
    <img
      src={report.imageUrl}
      alt={report.title}
      onError={() => setFailed(true)}
      className={`w-full rounded-3xl object-contain shadow-2xl shadow-black/20 ${className}`}
    />
  );
}

function ReportView({ report }: { report: GoldReport }) {
  const { sections, figures } = useMemo(() => {
    const blocks = parseBlocks(report.reportContent);
    return { sections: toSections(blocks), figures: getKeyFigures(blocks) };
  }, [report.reportContent]);
  const hasImage = Boolean(report.imageUrl);

  return (
    <article
      className={`grid min-w-0 gap-5 lg:gap-0 ${
        hasImage
          ? "lg:h-[75vh] lg:min-h-[480px] lg:max-h-[800px] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-stretch"
          : ""
      }`}
    >
      {hasImage && (
        <ReportImage report={report} className="max-h-[70vh] lg:h-full lg:max-h-none lg:min-h-0" />
      )}

      <div
        className={`min-w-0 space-y-5 ${
          hasImage
            ? "lg:col-start-2 lg:row-start-1 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pr-3 lg:[scrollbar-color:rgba(212,175,55,0.5)_transparent] lg:[scrollbar-width:thin]"
            : ""
        }`}
      >
        <div className="gi-rise rounded-3xl border border-amber-300/15 bg-[#16052e]/70 p-5 shadow-2xl shadow-black/20 sm:p-6">
          <time dateTime={report.reportDate} className="mb-1 block text-right text-sm font-semibold text-amber-300">
            {formatReportDate(report.reportDate)}
          </time>
          <h2 className="mt-1 text-balance text-xl font-extrabold leading-tight text-white sm:text-2xl">
            {report.title}
          </h2>
          {report.summary && (
            <p className="mt-3 max-w-[72ch] text-base leading-relaxed text-gray-300">
              {renderInline(report.summary)}
            </p>
          )}
        </div>

        {figures.length > 0 && <KeyFigures figures={figures} />}

        {sections.map((section, index) =>
          section.blocks.length === 0 ? (
            // Heading with nothing under it: a group title for the cards below.
            <h3 key={index} className="px-1 pt-4 text-2xl font-extrabold text-amber-200">
              {section.title}
            </h3>
          ) : (
            <section
              key={index}
              className="rounded-3xl border border-white/10 bg-[#16052e]/70 p-5 shadow-2xl shadow-black/20 sm:p-7"
            >
              {section.title && (
                <h3 className="mb-4 text-balance text-xl font-bold leading-snug text-amber-200">
                  {section.title}
                </h3>
              )}
              <div className="space-y-5">
                {section.blocks.map((block, blockIndex) => (
                  <BlockView key={blockIndex} block={block} />
                ))}
              </div>
            </section>
          ),
        )}
      </div>
    </article>
  );
}

function ReportFeed({ reports }: { reports: GoldReport[] }) {
  return (
    <div className="divide-y-2 divide-amber-300/35">
      {reports.map((report) => (
        <div key={report.id} className="py-10 first:pt-0 last:pb-0">
          <ReportView report={report} />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function GoldInsights() {
  const [reports, setReports] = useState<GoldReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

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
          <div className="flex shrink-0 flex-col gap-4 border-b border-amber-300/20 pb-4 lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:pb-2">
            <header className="min-w-0 lg:flex lg:items-baseline lg:gap-4">
              <p className="text-sm font-semibold text-amber-300 lg:hidden">OXYGOLD.AI · Market Research</p>
              <h1 className="mt-1 shrink-0 text-3xl font-extrabold tracking-tight lg:mt-0 lg:text-2xl">
                Gold Insights
              </h1>
              <p className="mt-2 text-base leading-relaxed text-gray-300 lg:mt-0 lg:truncate lg:text-sm">
                Daily gold and silver market research, price comparisons, and forecasts.
              </p>
            </header>
          </div>

          {loading && (
            <div
              role="status"
              aria-live="polite"
              className="overflow-hidden rounded-3xl border border-amber-300/15 bg-[#16052e]/70 shadow-2xl shadow-black/20"
            >
              <div className="flex items-center gap-4 border-b border-white/10 px-6 py-5 sm:px-8">
                <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-amber-300/25 bg-amber-300/[0.08]">
                  <span className="gi-spinner absolute inset-1 rounded-full border-2 border-transparent border-t-amber-300" />
                  <span className="h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_14px_rgba(245,211,108,0.8)]" />
                </span>
                <div>
                  <p className="font-semibold text-white">Preparing today&apos;s insights</p>
                  <p className="mt-1 text-sm text-gray-400">Fetching the latest gold and silver market report…</p>
                </div>
              </div>
              <div className="space-y-6 p-6 sm:p-8">
                <div className="space-y-3">
                  <div className="gi-shimmer h-3 w-28 rounded-full" />
                  <div className="gi-shimmer h-7 w-full max-w-2xl rounded-lg" />
                  <div className="gi-shimmer h-7 w-3/4 max-w-xl rounded-lg" />
                  <div className="gi-shimmer h-3 w-full max-w-3xl rounded-full" />
                  <div className="gi-shimmer h-3 w-2/3 max-w-xl rounded-full" />
                </div>
                <div className="space-y-3">
                  <div className="gi-shimmer h-5 w-48 rounded-lg" />
                  <div className="overflow-hidden rounded-2xl border border-white/10">
                    {[0, 1, 2].map((row) => (
                      <div key={row} className="grid grid-cols-3 gap-4 border-b border-white/10 p-4 last:border-b-0 sm:grid-cols-4">
                        {[0, 1, 2, 3].map((cell) => (
                          <div
                            key={cell}
                            className={`gi-shimmer h-3 rounded-full ${cell === 3 ? "hidden sm:block" : ""}`}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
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
            <ReportFeed reports={reports} />
          )}
        </div>
      </main>
      <OxyGoldFooter />
    </div>
  );
}