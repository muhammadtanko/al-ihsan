import pricing from "../../data/kadchma_pricing_structure.json";

// The price list itself lives in the database (see the backend seed) and is
// edited from Investigation Prices. Only the tariff document's own title and
// effective date are read from the source file, for the page header.
interface RawPricing {
  title: string;
  tariff_review: { effective_date: string };
}

const data = pricing as RawPricing;

export const PRICING_META = {
  title: data.title,
  effectiveDate: data.tariff_review.effective_date,
};
