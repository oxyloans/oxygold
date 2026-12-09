import React, { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

const ReturnRefundExchangePolicy: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-[#F5F2EE]">
      <main className="mx-auto max-w-4xl px-4 pb-16 pt-32 sm:px-6 sm:pt-36 lg:pt-40">
        <button
          type="button"
          onClick={() => navigate("/physical-gold")}
          className="mb-6 inline-flex items-center gap-1.5 text-[14px] font-medium text-[#8A8A8A] transition hover:text-[#8B6914] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
        </button>

        <div className="rounded-xl border border-[#E8E0D5] bg-white p-5 sm:p-8 md:p-10 lg:p-12">
          <h1 className="mb-2 text-[24px] font-serif font-bold text-[#1A1A1A] sm:text-[28px]">
            OxyGold – Return, Refund &amp; Exchange Policy
          </h1>
          <p className="mb-8 text-[12px] text-[#8A8A8A]">Effective Policy for Gold &amp; Silver Coins</p>

          <div className="space-y-7 text-[14px] leading-relaxed text-[#4A4A4A]">
            <section>
              <h2 className="mb-3 text-[17px] font-semibold text-[#1A1A1A] sm:text-[18px]">
                1. Non-Returnable Products
              </h2>
              <ul className="list-disc space-y-2 pl-5 sm:pl-6">
                <li>
                  All Gold Coins and Silver Coins sold through OxyGold are strictly non-returnable and non-exchangeable.
                </li>
                <li>
                  Returns or exchanges are not accepted for change of mind, personal preference, or fluctuations in gold and silver market prices.
                </li>
                <li>
                  Customers are advised to verify the coin weight, purity, quantity, and product details before placing an order.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-3 text-[17px] font-semibold text-[#1A1A1A] sm:text-[18px]">
                2. Damaged or Incorrect Products
              </h2>
              <ul className="list-disc space-y-2 pl-5 sm:pl-6">
                <li>
                  If a customer receives a damaged, defective, counterfeit, or incorrect product, they can contact OxyGold Customer Support.
                </li>
                <li>Such complaints will be reviewed and verified by our team.</li>
                <li>
                  Based on verification and applicable consumer protection laws, an appropriate resolution, including replacement or refund, will be provided.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-3 text-[17px] font-semibold text-[#1A1A1A] sm:text-[18px]">
                3. Order Cancellation
              </h2>
              <ul className="list-disc space-y-2 pl-5 sm:pl-6">
                <li>Orders cannot be cancelled once they have been processed or dispatched.</li>
                <li>
                  Any cancellation request before processing will be reviewed according to the order status.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-3 text-[17px] font-semibold text-[#1A1A1A] sm:text-[18px]">
                4. Refund Policy
              </h2>
              <ul className="list-disc space-y-2 pl-5 sm:pl-6">
                <li>
                  Refunds are not applicable for genuine gold and silver coins returned due to a change of mind.
                </li>
                <li>
                  Refunds will be considered only for verified eligible cases, including defective, incorrect, or undelivered products, as applicable under law.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="mb-3 text-[17px] font-semibold text-[#1A1A1A] sm:text-[18px]">
                5. Customer Support
              </h2>
              <p className="mb-3">
                For any queries or complaints regarding your order, please contact OxyGold Customer Support with your order ID and supporting photographs or videos.
              </p>
              <div className="rounded-lg border border-[#E8E0D5] bg-[#F5F2EE] p-4 space-y-1">
                <p className="font-semibold text-[#1A1A1A]">OXYIDEAS PARTNERS LLP</p>
                <p>
                  Email:{" "}
                  <a href="mailto:support@oxygold.ai" className="text-[#8B6914] hover:underline">
                    support@oxygold.ai
                  </a>
                </p>
                <p>
                  Phone:{" "}
                  <a href="tel:+918143271103" className="text-[#8B6914] hover:underline">
                    +91 81432 71103
                  </a>
                </p>
                <p>
                  Toll Free:{" "}
                  <a href="tel:04041897778" className="text-[#8B6914] hover:underline">
                    040 4189 7778
                  </a>{" "}
                  (24/7)
                </p>
              </div>
            </section>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-[13.5px] text-[#3B2F13]">
              <strong className="font-semibold text-[#1A1A1A]">Important Note:</strong> Gold Coins and Silver Coins are non-returnable and non-exchangeable, except in cases where a return, replacement, or refund is required under applicable consumer protection laws.
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default ReturnRefundExchangePolicy;
