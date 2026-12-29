// These patterns flag language for human review, including possible exceptions.
const rules: [string, RegExp, string, string, string][] = [
  [
    "Delay damages",
    /liquidated damages|late delivery|penalt(?:y|ies)/i,
    "High",
    "Delivery delays may reduce payment.",
    "Check the cap and budget schedule contingency.",
  ],
  [
    "Debarment",
    /blacklist|debarment/i,
    "High",
    "Future bids may be affected.",
    "Verify declarations and cure periods.",
  ],
  [
    "Termination",
    /terminat(?:e|ion)/i,
    "High",
    "Cancellation may leave unrecovered costs.",
    "Review notice periods and exit payments.",
  ],
  [
    "Payment terms",
    /payment.{0,60}\d+\s*days|retention money/i,
    "Medium",
    "Cash may be tied up.",
    "Model cash flow until acceptance and release.",
  ],
  [
    "Performance security",
    /performance (?:bank )?(?:guarantee|security)/i,
    "Medium",
    "Bank capacity may be needed.",
    "Check guarantee validity and release dates.",
  ],
  [
    "Warranty",
    /warrant(?:y|ies)/i,
    "Medium",
    "Support costs may continue beyond delivery.",
    "Price service and replacement parts.",
  ],
  [
    "Service levels",
    /\bSLA\b|service level|uptime/i,
    "Medium",
    "Service commitments may need extra staff.",
    "Check response windows and escalation coverage.",
  ],
  [
    "Onsite presence",
    /on[- ]?site/i,
    "Medium",
    "Local staffing may be necessary.",
    "Confirm locations and staff availability.",
  ],
  [
    "Bid security",
    /\bEMD\b|earnest money deposit/i,
    "Medium",
    "A deposit may affect available funds.",
    "Verify amount, exemptions and refund timing.",
  ],
];
export function reviewRisks(pages: unknown) {
  if (!Array.isArray(pages)) return [];
  return pages.flatMap((text, index) => {
    if (typeof text !== "string") return [];
    const clauses = text.split(/(?<=[.!?;])\s+/);
    return rules.flatMap(([title, pattern, severity, reason, action]) => {
      const source = clauses.find((x) => pattern.test(x));
      if (!source) return [];
      const start = Math.max(0, source.search(pattern) - 150);
      return [
        {
          title,
          severity,
          reason,
          action,
          page: index + 1,
          source: source.slice(start, start + 450),
        },
      ];
    });
  });
}
