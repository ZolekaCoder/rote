// Regression tests for Ad performance calculator. Run: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "./tool.mjs";

const cases = [
 {
  "id": "H001",
  "category": "history",
  "name": "Spend 880, revenue 3064",
  "input": {
   "revenue": 3064,
   "ad_spend": 880,
   "new_customers": 64,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": true,
   "result": {
    "roas": 3.48,
    "cac": 13.75,
    "break_even_roas": 1.61,
    "contribution": 1019.68
   },
   "checks": [
    {
     "id": "R4",
     "description": "Campaign earns back its spend after margin",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    },
    {
     "id": "R5",
     "description": "CAC stays under your ceiling",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    }
   ],
   "passed": true
  }
 },
 {
  "id": "H002",
  "category": "history",
  "name": "Spend 577, revenue 1509",
  "input": {
   "revenue": 1509,
   "ad_spend": 577,
   "new_customers": 79,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": true,
   "result": {
    "roas": 2.62,
    "cac": 7.3,
    "break_even_roas": 1.61,
    "contribution": 358.58
   },
   "checks": [
    {
     "id": "R4",
     "description": "Campaign earns back its spend after margin",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    },
    {
     "id": "R5",
     "description": "CAC stays under your ceiling",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    }
   ],
   "passed": true
  }
 },
 {
  "id": "H003",
  "category": "history",
  "name": "Spend 1683, revenue 7084",
  "input": {
   "revenue": 7084,
   "ad_spend": 1683,
   "new_customers": 41,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": true,
   "result": {
    "roas": 4.21,
    "cac": 41.05,
    "break_even_roas": 1.61,
    "contribution": 2709.08
   },
   "checks": [
    {
     "id": "R4",
     "description": "Campaign earns back its spend after margin",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    },
    {
     "id": "R5",
     "description": "CAC stays under your ceiling",
     "severity": "warning",
     "passed": false,
     "skipped": false,
     "message": "CAC 41.05 is above your ceiling of 35"
    }
   ],
   "passed": true
  }
 },
 {
  "id": "H004",
  "category": "history",
  "name": "Spend 330, revenue 906",
  "input": {
   "revenue": 906,
   "ad_spend": 330,
   "new_customers": 21,
   "gross_margin_percent": 60
  },
  "expected": {
   "ok": true,
   "result": {
    "roas": 2.75,
    "cac": 15.71,
    "break_even_roas": 1.67,
    "contribution": 213.6
   },
   "checks": [
    {
     "id": "R4",
     "description": "Campaign earns back its spend after margin",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    },
    {
     "id": "R5",
     "description": "CAC stays under your ceiling",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    }
   ],
   "passed": true
  }
 },
 {
  "id": "H005",
  "category": "history",
  "name": "Spend 913, revenue 3878",
  "input": {
   "revenue": 3878,
   "ad_spend": 913,
   "new_customers": 34,
   "gross_margin_percent": 64
  },
  "expected": {
   "ok": true,
   "result": {
    "roas": 4.25,
    "cac": 26.85,
    "break_even_roas": 1.56,
    "contribution": 1568.92
   },
   "checks": [
    {
     "id": "R4",
     "description": "Campaign earns back its spend after margin",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    },
    {
     "id": "R5",
     "description": "CAC stays under your ceiling",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    }
   ],
   "passed": true
  }
 },
 {
  "id": "H006",
  "category": "history",
  "name": "Spend 795, revenue 2839",
  "input": {
   "revenue": 2839,
   "ad_spend": 795,
   "new_customers": 55,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": true,
   "result": {
    "roas": 3.57,
    "cac": 14.45,
    "break_even_roas": 1.61,
    "contribution": 965.18
   },
   "checks": [
    {
     "id": "R4",
     "description": "Campaign earns back its spend after margin",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    },
    {
     "id": "R5",
     "description": "CAC stays under your ceiling",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    }
   ],
   "passed": true
  }
 },
 {
  "id": "H007",
  "category": "history",
  "name": "Spend 274, revenue 842",
  "input": {
   "revenue": 842,
   "ad_spend": 274,
   "new_customers": 39,
   "gross_margin_percent": 58
  },
  "expected": {
   "ok": true,
   "result": {
    "roas": 3.07,
    "cac": 7.03,
    "break_even_roas": 1.72,
    "contribution": 214.36
   },
   "checks": [
    {
     "id": "R4",
     "description": "Campaign earns back its spend after margin",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    },
    {
     "id": "R5",
     "description": "CAC stays under your ceiling",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    }
   ],
   "passed": true
  }
 },
 {
  "id": "H008",
  "category": "history",
  "name": "Spend 265, revenue 709",
  "input": {
   "revenue": 709,
   "ad_spend": 265,
   "new_customers": 42,
   "gross_margin_percent": 58
  },
  "expected": {
   "ok": true,
   "result": {
    "roas": 2.68,
    "cac": 6.31,
    "break_even_roas": 1.72,
    "contribution": 146.22
   },
   "checks": [
    {
     "id": "R4",
     "description": "Campaign earns back its spend after margin",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    },
    {
     "id": "R5",
     "description": "CAC stays under your ceiling",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    }
   ],
   "passed": true
  }
 },
 {
  "id": "B009",
  "category": "boundary",
  "name": "R1: ad_spend at 0 → rejected",
  "input": {
   "revenue": 3064,
   "ad_spend": 0,
   "new_customers": 64,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "RULE_VIOLATION",
    "rule": "R1",
    "message": "Ad spend is 0; ROAS needs spend above 0"
   }
  }
 },
 {
  "id": "B010",
  "category": "boundary",
  "name": "R1: ad_spend just above 0 → accepted",
  "input": {
   "revenue": 3064,
   "ad_spend": 0.01,
   "new_customers": 64,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": true,
   "result": {
    "roas": 306400,
    "cac": 0,
    "break_even_roas": 1.61,
    "contribution": 1899.67
   },
   "checks": [
    {
     "id": "R4",
     "description": "Campaign earns back its spend after margin",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    },
    {
     "id": "R5",
     "description": "CAC stays under your ceiling",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    }
   ],
   "passed": true
  }
 },
 {
  "id": "B011",
  "category": "boundary",
  "name": "R2: new_customers at 0 → rejected",
  "input": {
   "revenue": 3064,
   "ad_spend": 880,
   "new_customers": 0,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "RULE_VIOLATION",
    "rule": "R2",
    "message": "CAC needs at least one new customer (got 0)"
   }
  }
 },
 {
  "id": "B012",
  "category": "boundary",
  "name": "R2: new_customers just above 0 → accepted",
  "input": {
   "revenue": 3064,
   "ad_spend": 880,
   "new_customers": 1,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": true,
   "result": {
    "roas": 3.48,
    "cac": 880,
    "break_even_roas": 1.61,
    "contribution": 1019.68
   },
   "checks": [
    {
     "id": "R4",
     "description": "Campaign earns back its spend after margin",
     "severity": "warning",
     "passed": true,
     "skipped": false,
     "message": null
    },
    {
     "id": "R5",
     "description": "CAC stays under your ceiling",
     "severity": "warning",
     "passed": false,
     "skipped": false,
     "message": "CAC 880 is above your ceiling of 35"
    }
   ],
   "passed": true
  }
 },
 {
  "id": "I013",
  "category": "invalid",
  "name": "Revenue missing",
  "input": {
   "ad_spend": 880,
   "new_customers": 64,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "Revenue is required",
    "fields": [
     {
      "field": "revenue",
      "message": "Revenue is required"
     }
    ]
   }
  }
 },
 {
  "id": "I014",
  "category": "invalid",
  "name": "Revenue malformed (\"about twelve\")",
  "input": {
   "revenue": "about twelve",
   "ad_spend": 880,
   "new_customers": 64,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "Revenue must be a number",
    "fields": [
     {
      "field": "revenue",
      "message": "Revenue must be a number"
     }
    ]
   }
  }
 },
 {
  "id": "I015",
  "category": "invalid",
  "name": "Revenue below 0",
  "input": {
   "revenue": -1,
   "ad_spend": 880,
   "new_customers": 64,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "Revenue must be at least 0",
    "fields": [
     {
      "field": "revenue",
      "message": "Revenue must be at least 0"
     }
    ]
   }
  }
 },
 {
  "id": "I016",
  "category": "invalid",
  "name": "Ad spend missing",
  "input": {
   "revenue": 3064,
   "new_customers": 64,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "Ad spend is required",
    "fields": [
     {
      "field": "ad_spend",
      "message": "Ad spend is required"
     }
    ]
   }
  }
 },
 {
  "id": "I017",
  "category": "invalid",
  "name": "Ad spend malformed (\"about twelve\")",
  "input": {
   "revenue": 3064,
   "ad_spend": "about twelve",
   "new_customers": 64,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "Ad spend must be a number",
    "fields": [
     {
      "field": "ad_spend",
      "message": "Ad spend must be a number"
     }
    ]
   }
  }
 },
 {
  "id": "I018",
  "category": "invalid",
  "name": "Ad spend below 0",
  "input": {
   "revenue": 3064,
   "ad_spend": -1,
   "new_customers": 64,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "Ad spend must be at least 0",
    "fields": [
     {
      "field": "ad_spend",
      "message": "Ad spend must be at least 0"
     }
    ]
   }
  }
 },
 {
  "id": "I019",
  "category": "invalid",
  "name": "New customers missing",
  "input": {
   "revenue": 3064,
   "ad_spend": 880,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "New customers is required",
    "fields": [
     {
      "field": "new_customers",
      "message": "New customers is required"
     }
    ]
   }
  }
 },
 {
  "id": "I020",
  "category": "invalid",
  "name": "New customers malformed (2.5)",
  "input": {
   "revenue": 3064,
   "ad_spend": 880,
   "new_customers": 2.5,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "New customers must be a whole number",
    "fields": [
     {
      "field": "new_customers",
      "message": "New customers must be a whole number"
     }
    ]
   }
  }
 },
 {
  "id": "I021",
  "category": "invalid",
  "name": "New customers below 0",
  "input": {
   "revenue": 3064,
   "ad_spend": 880,
   "new_customers": -1,
   "gross_margin_percent": 62
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "New customers must be at least 0",
    "fields": [
     {
      "field": "new_customers",
      "message": "New customers must be at least 0"
     }
    ]
   }
  }
 },
 {
  "id": "I022",
  "category": "invalid",
  "name": "Gross margin % missing",
  "input": {
   "revenue": 3064,
   "ad_spend": 880,
   "new_customers": 64
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "Gross margin % is required",
    "fields": [
     {
      "field": "gross_margin_percent",
      "message": "Gross margin % is required"
     }
    ]
   }
  }
 },
 {
  "id": "I023",
  "category": "invalid",
  "name": "Gross margin % malformed (\"about twelve\")",
  "input": {
   "revenue": 3064,
   "ad_spend": 880,
   "new_customers": 64,
   "gross_margin_percent": "about twelve"
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "Gross margin % must be a number",
    "fields": [
     {
      "field": "gross_margin_percent",
      "message": "Gross margin % must be a number"
     }
    ]
   }
  }
 },
 {
  "id": "I024",
  "category": "invalid",
  "name": "Gross margin % below 0",
  "input": {
   "revenue": 3064,
   "ad_spend": 880,
   "new_customers": 64,
   "gross_margin_percent": -1
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "Gross margin % must be at least 0",
    "fields": [
     {
      "field": "gross_margin_percent",
      "message": "Gross margin % must be at least 0"
     }
    ]
   }
  }
 },
 {
  "id": "I025",
  "category": "invalid",
  "name": "Unknown field (typo)",
  "input": {
   "revenue": 3064,
   "ad_spend": 880,
   "new_customers": 64,
   "gross_margin_percent": 62,
   "revenue_typo": 1
  },
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "Unknown field. Expected one of: revenue, ad_spend, new_customers, gross_margin_percent",
    "fields": [
     {
      "field": "revenue_typo",
      "message": "Unknown field. Expected one of: revenue, ad_spend, new_customers, gross_margin_percent"
     }
    ]
   }
  }
 },
 {
  "id": "I026",
  "category": "invalid",
  "name": "Body is not an object",
  "input": null,
  "expected": {
   "ok": false,
   "error": {
    "code": "VALIDATION_ERROR",
    "message": "Send a JSON object with the tool's inputs",
    "fields": [
     {
      "field": "(body)",
      "message": "Send a JSON object with the tool's inputs"
     }
    ]
   }
  }
 }
];

for (const c of cases) {
  test(`${c.id} [${c.category}] ${c.name}`, () => {
    assert.deepEqual(run(c.input), c.expected);
  });
}

test("deterministic: same input, same output", () => {
  for (const c of cases) assert.deepEqual(run(structuredClone(c.input)), run(structuredClone(c.input)));
});
