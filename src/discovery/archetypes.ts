/**
 * Offline synthesizer knowledge: task archetypes recognised by vocabulary.
 * Used only when no model is available. Each archetype is a spec *template*
 * whose business-rule values are filled from evidence in the user's own
 * history (see offline.ts), then compiled by the same compiler as model output.
 */
import type { Spec } from "../engine/spec";

export interface Archetype {
  key: string;
  name: string;
  /** weighted vocabulary used to score a conversation */
  terms: Record<string, number>;
  automatable: boolean;
  why: string;
  template?: Omit<Spec, "examples">;
  /** aliases used to lift labelled numbers from user messages and assistant answers */
  inputAliases?: Record<string, string[]>;
  outputAliases?: Record<string, string[]>;
  /** param extraction: regex over user text; first capture group is the value */
  paramPatterns?: Record<string, RegExp[]>;
}

const F = (name: string, label: string, type: Spec["inputs"][number]["type"], example: string | number | boolean, extra: Partial<Spec["inputs"][number]> = {}): Spec["inputs"][number] => ({
  name, label, type, example, required: true, choices: [], min: null, help: "", ...extra,
});

export const ARCHETYPES: Archetype[] = [
  {
    key: "promo-check",
    name: "Check promo copy against campaign rules",
    terms: { promo: 3, campaign: 2, check: 1, headline: 2, discount: 2, "% off": 2, landing: 1, rules: 1, "before i send": 2, "sanity check": 2, "subject line": 1, launch: 1, review: 1 },
    automatable: true,
    why: "Every check you asked for is a fixed rule: a discount cap, date order, campaign length, headline length per channel and an approved domain.",
    template: {
      name: "Promo checker",
      slug: "promo-checker",
      summary: "Checks a promotion against your campaign rules before it goes out.",
      inputs: [
        F("headline", "Headline", "text", "Spring drop: 35% off every sourdough kit", { help: "The line customers see first" }),
        F("discount_percent", "Discount %", "number", 35, { min: 0, help: "Percentage off, e.g. 35" }),
        F("start_date", "Starts", "date", "2026-03-02"),
        F("end_date", "Ends", "date", "2026-03-16"),
        F("channel", "Channel", "choice", "email", { choices: ["email", "instagram", "tiktok", "site"] }),
        F("landing_url", "Landing page", "url", "https://kettleandcrumb.com/collections/spring", { help: "Where the promo sends people" }),
      ],
      params: [
        { name: "max_discount", label: "Largest discount allowed (%)", type: "number", value: 40, evidence: [] },
        { name: "max_campaign_days", label: "Longest campaign (days)", type: "number", value: 21, evidence: [] },
        { name: "email_headline_max", label: "Email headline limit (characters)", type: "number", value: 60, evidence: [] },
        { name: "social_headline_max", label: "TikTok / Instagram headline limit (characters)", type: "number", value: 40, evidence: [] },
        { name: "brand_domain", label: "Approved website", type: "text", value: "kettleandcrumb.com", evidence: [] },
      ],
      rules: [
        { id: "R1", kind: "check", severity: "error", description: "Discount is never above the cap", when: "", assert: "discount_percent <= max_discount", message: "Discount is {discount_percent}%; the most you allow is {max_discount}%", evidence: [] },
        { id: "R2", kind: "check", severity: "error", description: "The promo ends after it starts", when: "", assert: "end_date > start_date", message: "Ends {end_date}, which is not after it starts ({start_date})", evidence: [] },
        { id: "R3", kind: "check", severity: "error", description: "Campaigns run no longer than the limit", when: "", assert: "days_between(start_date, end_date) <= max_campaign_days", message: "Runs {campaign_days} days; your limit is {max_campaign_days}", evidence: [] },
        { id: "R4", kind: "check", severity: "error", description: "Email headlines fit the email limit", when: "channel == \"email\"", assert: "len(headline) <= email_headline_max", message: "Headline is {headline_length} characters; email allows {email_headline_max}", evidence: [] },
        { id: "R5", kind: "check", severity: "error", description: "Social headlines fit the TikTok / Instagram limit", when: "in_list(channel, \"tiktok\", \"instagram\")", assert: "len(headline) <= social_headline_max", message: "Headline is {headline_length} characters; {channel} allows {social_headline_max}", evidence: [] },
        { id: "R6", kind: "check", severity: "error", description: "Links go to your own site over https", when: "", assert: "url_scheme(landing_url) == \"https\" and url_host(landing_url) == brand_domain", message: "Link goes to {landing_url}; it must be https on {brand_domain}", evidence: [] },
        { id: "R7", kind: "check", severity: "warning", description: "Avoid claims you have been told not to make", when: "", assert: "not contains_any(headline, \"guaranteed\", \"risk-free\", \"cure\", \"best in the world\")", message: "Headline uses a phrase you avoid (guaranteed, risk-free, cure, best in the world)", evidence: [] },
      ],
      outputs: [
        { name: "campaign_days", label: "Campaign length (days)", formula: "days_between(start_date, end_date)", format: "number" },
        { name: "headline_length", label: "Headline length", formula: "len(headline)", format: "number" },
      ],
    },
    inputAliases: { discount_percent: ["discount", "off"], headline: ["headline", "subject"], landing_url: ["link", "url", "landing"] },
    paramPatterns: {
      max_discount: [/never (?:more|go above|go over|exceed)[^0-9]{0,20}(\d{1,2})\s?%/i, /(?:cap|max(?:imum)?|ceiling)[^0-9.]{0,25}(\d{1,2})\s?%/i, /no more than (\d{1,2})\s?%/i],
      max_campaign_days: [/(?:no longer than|max(?:imum)?|longer than|over|more than) (\d{1,2}) days/i, /(\d{1,2})[- ]day (?:max|limit|cap)/i],
      email_headline_max: [/email[^.]{0,40}?(\d{2}) char/i, /(\d{2}) char[^.]{0,30}email/i],
      social_headline_max: [/(?:tiktok|instagram|social)[^.]{0,40}?(\d{2}) char/i, /(\d{2}) char[^.]{0,30}(?:tiktok|instagram)/i],
    },
  },
  {
    key: "utm-builder",
    name: "Build UTM tracking links",
    terms: { utm: 5, "tracking link": 4, "utm_source": 4, "utm_campaign": 4, tracking: 1, link: 1, "google analytics": 2, medium: 1 },
    automatable: true,
    why: "A tracking link is the landing page plus five slugified parameters. There is one right answer.",
    template: {
      name: "UTM link builder",
      slug: "utm-link-builder",
      summary: "Builds a consistent, tagged tracking link for any campaign.",
      inputs: [
        F("landing_url", "Landing page", "url", "https://kettleandcrumb.com/products/sourdough-kit"),
        F("source", "Source", "text", "Instagram", { help: "Where the click comes from: newsletter, instagram, tiktok…" }),
        F("medium", "Medium", "choice", "social", { choices: ["email", "social", "paid_social", "cpc", "affiliate", "sms"] }),
        F("campaign", "Campaign", "text", "Spring Drop 2026"),
        F("content", "Content (optional)", "text", "reel-1", { required: false, help: "Which creative or placement" }),
      ],
      params: [{ name: "brand_domain", label: "Approved website", type: "text", value: "kettleandcrumb.com", evidence: [] }],
      rules: [
        { id: "R1", kind: "precondition", severity: "error", description: "Campaign name contains letters or numbers", when: "", assert: "len(slugify(campaign)) > 0", message: "Campaign \"{campaign}\" has no letters or numbers to tag with", evidence: [] },
        { id: "R2", kind: "precondition", severity: "error", description: "Source contains letters or numbers", when: "", assert: "len(slugify(source)) > 0", message: "Source \"{source}\" has no letters or numbers to tag with", evidence: [] },
        { id: "R3", kind: "check", severity: "warning", description: "Links point at your own site", when: "", assert: "url_host(landing_url) == brand_domain", message: "This link goes to {landing_url}, not {brand_domain}", evidence: [] },
      ],
      outputs: [
        { name: "tracked_url", label: "Tracking link", formula: "with_query(landing_url, \"utm_source\", slugify(source), \"utm_medium\", medium, \"utm_campaign\", slugify(campaign), \"utm_content\", slugify(content))", format: "url" },
      ],
    },
  },
  {
    key: "roas-cac",
    name: "Calculate ROAS, CAC and break-even",
    terms: { roas: 5, cac: 4, "ad spend": 3, "break-even": 3, "break even": 3, revenue: 1, margin: 1, "return on ad spend": 4, "cost per acquisition": 3, "new customers": 2 },
    automatable: true,
    why: "Ratios of numbers you already have. Arithmetic should not vary between chats.",
    template: {
      name: "Ad performance calculator",
      slug: "ad-performance",
      summary: "ROAS, CAC, break-even ROAS and contribution from one set of campaign numbers.",
      inputs: [
        F("revenue", "Revenue", "number", 4850, { min: 0, help: "Attributed revenue, in your currency" }),
        F("ad_spend", "Ad spend", "number", 1520, { min: 0 }),
        F("new_customers", "New customers", "integer", 41, { min: 0 }),
        F("gross_margin_percent", "Gross margin %", "number", 62, { min: 0 }),
      ],
      params: [
        { name: "max_cac", label: "Highest acceptable CAC", type: "number", value: 35, evidence: [] },
      ],
      rules: [
        { id: "R1", kind: "precondition", severity: "error", description: "Ad spend is above zero", when: "", assert: "ad_spend > 0", message: "Ad spend is {ad_spend}; ROAS needs spend above 0", evidence: [] },
        { id: "R2", kind: "precondition", severity: "error", description: "At least one new customer", when: "", assert: "new_customers > 0", message: "CAC needs at least one new customer (got {new_customers})", evidence: [] },
        { id: "R3", kind: "precondition", severity: "error", description: "Margin is between 0 and 100%", when: "", assert: "gross_margin_percent > 0 and gross_margin_percent <= 100", message: "Gross margin must be above 0% and at most 100% (got {gross_margin_percent}%)", evidence: [] },
        { id: "R4", kind: "check", severity: "warning", description: "Campaign earns back its spend after margin", when: "", assert: "roas >= break_even_roas", message: "ROAS {roas} is below break-even {break_even_roas}", evidence: [] },
        { id: "R5", kind: "check", severity: "warning", description: "CAC stays under your ceiling", when: "", assert: "cac <= max_cac", message: "CAC {cac} is above your ceiling of {max_cac}", evidence: [] },
      ],
      outputs: [
        { name: "roas", label: "ROAS", formula: "round(revenue / ad_spend, 2)", format: "ratio" },
        { name: "cac", label: "CAC", formula: "round(ad_spend / new_customers, 2)", format: "currency" },
        { name: "break_even_roas", label: "Break-even ROAS", formula: "round(100 / gross_margin_percent, 2)", format: "ratio" },
        { name: "contribution", label: "Contribution after ads", formula: "round(revenue * gross_margin_percent / 100 - ad_spend, 2)", format: "currency" },
      ],
    },
    inputAliases: { revenue: ["revenue", "sales", "made"], ad_spend: ["spend", "spent", "ad spend", "budget"], new_customers: ["new customers", "customers", "orders"], gross_margin_percent: ["margin", "gross margin"] },
    outputAliases: { roas: ["roas"], cac: ["cac", "cost per acquisition"], break_even_roas: ["break-even roas", "break even roas", "break-even"] },
    paramPatterns: { max_cac: [/cac (?:under|below|above|over|ceiling of|target of|max(?:imum)? of)[^0-9]{0,6}(\d{1,3})/i, /(?:keep|want) cac (?:under|below)[^0-9]{0,6}(\d{1,3})/i] },
  },
  {
    key: "discount-code",
    name: "Validate discount code format and expiry",
    terms: { "discount code": 5, "promo code": 4, code: 1, expiry: 3, expires: 3, coupon: 4, shopify: 1, valid: 1 },
    automatable: true,
    why: "Code format, prefix, expiry and cap are fixed rules you repeat every time.",
    template: {
      name: "Discount code checker",
      slug: "discount-code-checker",
      summary: "Checks a discount code's format, prefix, expiry and size before you publish it.",
      inputs: [
        F("code", "Code", "text", "KCSPRING35"),
        F("percent_off", "Percent off", "number", 35, { min: 0 }),
        F("expires_on", "Expires", "date", "2026-03-31"),
        F("as_of", "Checking on", "date", "2026-03-01", { help: "The date you are checking for (tools never read the clock)" }),
      ],
      params: [
        { name: "code_prefix", label: "Required prefix", type: "text", value: "KC", evidence: [] },
        { name: "max_discount", label: "Largest discount allowed (%)", type: "number", value: 40, evidence: [] },
        { name: "max_days_live", label: "Longest a code may stay live (days)", type: "number", value: 60, evidence: [] },
      ],
      rules: [
        { id: "R1", kind: "check", severity: "error", description: "Code is 4–12 capital letters or digits", when: "", assert: "matches(code, \"^[A-Z0-9]{4,12}$\")", message: "\"{code}\" must be 4–12 capital letters or digits, no spaces", evidence: [] },
        { id: "R2", kind: "check", severity: "error", description: "Code starts with the brand prefix", when: "", assert: "starts_with(code, code_prefix)", message: "\"{code}\" must start with {code_prefix}", evidence: [] },
        { id: "R3", kind: "check", severity: "error", description: "Code has not already expired", when: "", assert: "expires_on >= as_of", message: "Expired on {expires_on}", evidence: [] },
        { id: "R4", kind: "check", severity: "error", description: "Discount is never above the cap", when: "", assert: "percent_off <= max_discount", message: "{percent_off}% is above your cap of {max_discount}%", evidence: [] },
        { id: "R5", kind: "check", severity: "warning", description: "Codes don't stay live too long", when: "", assert: "days_left <= max_days_live", message: "Live for {days_left} days; you usually keep codes under {max_days_live}", evidence: [] },
      ],
      outputs: [{ name: "days_left", label: "Days left", formula: "days_between(as_of, expires_on)", format: "number" }],
    },
    paramPatterns: { code_prefix: [/(?:start|begin)s? with ["“']?([A-Z]{2,4})["”']?/], max_discount: [/never (?:more|go above|go over|exceed)[^0-9]{0,20}(\d{1,2})\s?%/i, /no more than (\d{1,2})\s?%/i] },
  },
  {
    key: "ab-significance",
    name: "Email A/B test significance",
    terms: { "a/b": 5, "ab test": 4, "split test": 4, significant: 4, significance: 4, variant: 2, "open rate": 2, "conversion rate": 2, winner: 2, "p-value": 3 },
    automatable: true,
    why: "A two-proportion z-test is a closed formula. It should never be a judgment call.",
    template: {
      name: "A/B test significance",
      slug: "ab-significance",
      summary: "Tells you whether variant B really beat A, with a two-proportion z-test.",
      inputs: [
        F("visitors_a", "Recipients / visitors A", "integer", 2400, { min: 0 }),
        F("conversions_a", "Conversions A", "integer", 312, { min: 0, help: "Opens, clicks or orders, whichever you are testing" }),
        F("visitors_b", "Recipients / visitors B", "integer", 2400, { min: 0 }),
        F("conversions_b", "Conversions B", "integer", 361, { min: 0 }),
      ],
      params: [{ name: "confidence_level", label: "Confidence required (%)", type: "number", value: 95, evidence: [] }],
      rules: [
        { id: "R1", kind: "precondition", severity: "error", description: "Both variants had visitors", when: "", assert: "visitors_a > 0 and visitors_b > 0", message: "Each variant needs at least one visitor", evidence: [] },
        { id: "R2", kind: "precondition", severity: "error", description: "Conversions never exceed visitors", when: "", assert: "conversions_a <= visitors_a and conversions_b <= visitors_b", message: "Conversions can't exceed visitors (A: {conversions_a}/{visitors_a}, B: {conversions_b}/{visitors_b})", evidence: [] },
        { id: "R3", kind: "precondition", severity: "error", description: "At least one conversion overall", when: "", assert: "conversions_a + conversions_b > 0 and conversions_a + conversions_b < visitors_a + visitors_b", message: "Significance can't be computed when every visitor converted or none did", evidence: [] },
      ],
      outputs: [
        { name: "rate_a", label: "Rate A %", formula: "round(percent(conversions_a, visitors_a), 2)", format: "percent" },
        { name: "rate_b", label: "Rate B %", formula: "round(percent(conversions_b, visitors_b), 2)", format: "percent" },
        { name: "pooled", label: "Pooled rate", formula: "(conversions_a + conversions_b) / (visitors_a + visitors_b)", format: "number" },
        { name: "z_score", label: "z-score", formula: "round((conversions_b / visitors_b - conversions_a / visitors_a) / sqrt(pooled * (1 - pooled) * (1 / visitors_a + 1 / visitors_b)), 3)", format: "number" },
        { name: "p_value", label: "p-value", formula: "round(2 * (1 - normal_cdf(abs(z_score))), 4)", format: "number" },
        { name: "significant", label: "Significant", formula: "p_value < 1 - confidence_level / 100", format: "boolean" },
        { name: "winner", label: "Verdict", formula: "if(significant, if(z_score > 0, \"B wins\", \"A wins\"), \"No clear winner yet\")", format: "text" },
      ],
    },
    inputAliases: { visitors_a: ["a sent", "a recipients", "a visitors", "version a"], conversions_a: ["a opens", "a clicks", "a conversions"], visitors_b: ["b sent", "b recipients", "b visitors", "version b"], conversions_b: ["b opens", "b clicks", "b conversions"] },
  },
  {
    key: "captions",
    name: "Write social captions",
    terms: { caption: 5, captions: 5, instagram: 1, hashtags: 3, write: 1, ideas: 2, hook: 2, tone: 2, voice: 1, reel: 1 },
    automatable: false,
    why: "Captions need taste and fresh wording each time. Keep using AI for these.",
  },
  {
    key: "copywriting",
    name: "Draft product or blog copy",
    terms: { "product description": 4, blog: 4, rewrite: 3, draft: 3, "about page": 3, newsletter: 1, story: 2, write: 1 },
    automatable: false,
    why: "Open-ended writing. No single right answer to compile.",
  },
];
