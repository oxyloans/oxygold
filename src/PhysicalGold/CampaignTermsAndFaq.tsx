import { useRef, useState, type ReactNode } from "react";
import { Building2, ChevronDown, ChevronUp, HelpCircle, ShieldCheck, X } from "lucide-react";

export interface CampaignTerm {
  title: string;
  body: string;
}

export interface CampaignFaq {
  question: string;
  answer: string;
}

export const CAMPAIGN_TERMS: CampaignTerm[] = [
  {
    title: "Who can enter.",
    body: "Registered OXYGOLD customers aged 18+. Entrants outside India may enter only if they take delivery within India and hold a valid Indian identity document (PAN or Aadhaar). Payment in INR only.",
  },
  {
    title: "How to enter.",
    body: "Make a qualifying purchase of at least the minimum shown on the campaign page within a draw’s purchase window. Each draw includes only customers who purchased within that same window.",
  },
  {
    title: "Daily entry.",
    body: "The lucky draw runs once per day at the time shown on the campaign page. Each draw covers the purchase window ending at that draw — from the previous draw up to this draw’s time. If you buy after a draw has already happened, your entry counts for the next draw. Earlier windows do not carry forward.",
  },
  {
  title: "One Entry Per Draw.",
  body: "Each customer is eligible for only one entry per lucky draw, regardless of the number or quantity of eligible products purchased during the campaign period.",
  },
  {
    title: "Winner selection.",
    body: "Winners are picked at random from that draw’s eligible buyers.",
  },
  {
    title: "Previous winners.",
    body: "By default, once you win you are excluded from later draws. For a campaign where the organiser enables it, a previous winner may remain eligible — but only if they purchase again within that draw’s window. No purchase in that window means no entry, winner or not.",
  },
  {
    title: "Prizes.",
    body: "As described on the campaign page. Prizes are not transferable and not exchangeable for cash unless stated.",
  },
  {
    title: "Winner details & consent.",
    body: "Your name, email and city are displayed for all winners. Consenting to show these is required to enter — a customer who does not give this consent is not eligible for the draw. Your mobile number is never shown publicly. A winner photo is shown only if you upload one and it is approved.",
  },
  {
    title: "Delivery.",
    body: "Prizes and orders are delivered within 4 to 14 days via our logistics partner Sequel. Gold and silver shipments are insured from pickup through to delivery. Winners are not charged anything at the time of prize delivery.",
  },
  {
    title: "Self-pickup.",
    body: "Where a campaign offers pickup, you may choose Self-Pickup and collect your prize in person from a listed OXYGOLD pickup point (valid Indian ID required). A prize is fulfilled either by delivery or by pickup — not both.",
  },
  {
    title: "Fees & taxes.",
    body: "Prices include applicable GST; a handling fee applies and is shown at checkout before payment. The amount you pay at checkout is final — no further charges apply afterwards. Payment in INR only. Cash on delivery is not available.",
  },
  {
    title: "Cancellations & refunds.",
    body: "Orders cannot be cancelled once placed, and all sales are final — no refunds. Cash on delivery (COD) is not available; payment is online only at checkout.",
  },
  {
    title: "Fair play.",
    body: "We may disqualify entries that are fraudulent, duplicated, or in breach of these terms.",
  },
  {
    title: "General.",
    body: "OXYGOLD may amend, suspend or withdraw a campaign at any time.",
  },
];

export const CAMPAIGN_FAQS: CampaignFaq[] = [
  {
    question: "How do I enter?",
    answer:
      "Buy at least the minimum shown on the campaign page within that draw’s purchase window. For example, if the minimum is 1 gram, a purchase of 1 gram or more inside that window enters you in that draw.",
  },
  {
    question: "Do I have to buy every day?",
    answer:
      "Yes — each draw only includes people who bought within that draw’s window. A purchase made just after a draw counts for the next draw.",
  },
  {
    question: "Which draw am I in?",
    answer:
      "Say the draw is 6pm daily. Monday’s 6pm draw covers purchases from Sunday 6pm to Monday 6pm. If you buy at Monday 6:01pm (just after Monday’s draw), your entry counts for the Tuesday 6pm draw.",
  },
  {
    question: "I bought twice in one window — two chances?",
    answer: "No, one entry per customer per draw window.",
  },
  {
  question: "Which products are eligible for the lucky draw?",
  answer:
    "To participate, you must purchase an eligible product listed in the campaign. Only purchases of the specified eligible products will qualify for the lucky draw. Please check the campaign details before making a purchase.",
  },
  {
    question: "Can I win more than once?",
    answer:
      "Only if that campaign allows previous winners and you buy again within that draw’s window. For example: you won Monday. If the campaign allows previous winners, you’re in Tuesday’s draw only if you buy again on Tuesday; if it doesn’t, you’re out of all later draws.",
  },
  {
    question: "Can I enter from outside India?",
    answer:
      "Yes, but only if delivery is within India, payment is in INR, and you have a valid Indian ID (PAN or Aadhaar).",
  },
  {
    question: "Will my details be shown publicly?",
    answer:
      "Your name, email and city are shown for winners, and you must consent to that to enter. Your mobile number is never shown publicly.",
  },
  {
    question: "When will I get my prize?",
    answer: "Within 4–14 days, via Sequel, insured the whole way.",
  },
  {
    question: "Do you deliver everywhere?",
    answer: "Yes — we deliver anywhere in India.",
  },
  {
    question: "Any extra charges?",
    answer:
      "On purchases, GST is included and a handling fee is shown at checkout. There is no charge at the time of prize delivery — prizes are delivered free to the winner. Whatever you pay at checkout is final — nothing more is charged later.",
  },
];

type ActiveInfoTab = "terms" | "faq" | null;

/**
 * Renders the top campaign toolbar with filter slot on the left and
 * Terms & Conditions / FAQs toggle buttons on the right, and shows the
 * selected panel below the campaigns content.
 */
export default function CampaignTermsAndFaq({
  leftSlot,
  children,
}: {
  leftSlot?: ReactNode;
  children?: ReactNode;
}) {
  const [activeInfo, setActiveInfo] = useState<ActiveInfoTab>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const drawerRef = useRef<HTMLElement | null>(null);

  const toggleTab = (tab: Exclude<ActiveInfoTab, null>) => {
    const next = activeInfo === tab ? null : tab;
    setActiveInfo(next);
    if (next) {
      requestAnimationFrame(() => {
        drawerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
    }
  };

  return (
    <>
      <div className="og-campaigns-toolbar">
        {leftSlot}
        <div className="og-info-buttons" role="group" aria-label="Campaign rules and help">
          <button
            type="button"
            className={`og-info-btn ${activeInfo === "terms" ? "is-active" : ""}`}
            aria-expanded={activeInfo === "terms"}
            onClick={() => toggleTab("terms")}
          >
            <ShieldCheck size={15} />
            Terms &amp; Conditions
          </button>
          <button
            type="button"
            className={`og-info-btn ${activeInfo === "faq" ? "is-active" : ""}`}
            aria-expanded={activeInfo === "faq"}
            onClick={() => toggleTab("faq")}
          >
            <HelpCircle size={15} />
            FAQs
          </button>
        </div>
      </div>

      {children}

      {activeInfo === "terms" && (
        <section
          ref={drawerRef}
          className="og-panel og-info-drawer"
          aria-label="Campaign Terms and Conditions"
        >
          <div className="og-section-head">
            <h2>
              <ShieldCheck size={19} /> Terms &amp; Conditions
            </h2>
            <button
              type="button"
              className="og-info-close"
              aria-label="Close Terms and Conditions"
              onClick={() => setActiveInfo(null)}
            >
              <X size={16} />
            </button>
          </div>
          <ol className="og-terms-list">
            {CAMPAIGN_TERMS.map((term, idx) => (
              <li key={term.title} className="og-terms-item">
                <span className="og-terms-num">{idx + 1}.</span>
                <div>
                  <strong>{term.title}</strong> {term.body}
                </div>
              </li>
            ))}
          </ol>
          <div className="og-seller-inline">
            <div className="og-seller-head">
              <Building2 size={16} />
              <h3>Seller details</h3>
            </div>
            <p>
              Sold by <strong>OXYIDEAS PARTNERS LLP</strong> (LLPIN AAV-1272), operating the OXYGOLD
              platform. GSTIN: <strong>36AAHFO2441C1ZN</strong>. Principal place of business:
              Ground Floor, Block C, CC-03, Indu Fortune Fields – The Annexe, KPHB 13th Phase Road,
              Hyderabad, Rangareddy, Telangana 500085.
            </p>
          </div>
        </section>
      )}

      {activeInfo === "faq" && (
        <section
          ref={drawerRef}
          className="og-panel og-info-drawer"
          aria-label="Campaign Frequently Asked Questions"
        >
          <div className="og-section-head">
            <h2>
              <HelpCircle size={19} /> Frequently Asked Questions
            </h2>
            <button
              type="button"
              className="og-info-close"
              aria-label="Close FAQs"
              onClick={() => setActiveInfo(null)}
            >
              <X size={16} />
            </button>
          </div>
          <div className="og-faq-list">
            {CAMPAIGN_FAQS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.question} className={`og-faq-item ${isOpen ? "is-open" : ""}`}>
                  <button
                    type="button"
                    className="og-faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  >
                    <span>{item.question}</span>
                    {isOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                  </button>
                  {isOpen && <p className="og-faq-answer">{item.answer}</p>}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
