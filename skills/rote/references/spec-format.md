# Rote spec format

`rote brief <id>` prints the authoritative guide and the operations list. This file adds a complete example. Write JSON with exactly these top-level keys.

```json
{
  "name": "VAT invoice total",
  "slug": "vat-invoice-total",
  "summary": "Adds VAT to an invoice subtotal.",
  "inputs": [
    { "name": "subtotal", "label": "Subtotal", "type": "number", "required": true, "choices": [], "min": 0, "help": "Before VAT", "example": 1200 }
  ],
  "params": [
    { "name": "vat_rate", "label": "VAT rate (%)", "type": "number", "value": 15,
      "evidence": [{ "conversationId": "vat-0", "quote": "Add VAT at 15%" }] }
  ],
  "rules": [
    { "id": "R1", "kind": "precondition", "severity": "error", "description": "The subtotal is not negative",
      "when": "", "assert": "subtotal >= 0", "message": "Subtotal is {subtotal}; it can't be negative", "evidence": [] }
  ],
  "outputs": [
    { "name": "vat", "label": "VAT", "formula": "round(subtotal * vat_rate / 100, 2)", "format": "currency" },
    { "name": "total", "label": "Total", "formula": "round(subtotal + vat, 2)", "format": "currency" }
  ],
  "examples": [
    { "conversationId": "vat-0", "note": "R1200 invoice", "input": { "subtotal": 1200 }, "expected": { "vat": 180, "total": 1380 } }
  ]
}
```

## Rules of thumb

- **Inputs** are what the person types each time. **Params** are their standing business values (rates, caps, approved domains). Take each param's value from what they said, and quote it.
- An input's `type` is one of `number`, `integer`, `text`, `date` (YYYY-MM-DD), `url`, `choice` (with `choices`) or `boolean`. A param's `type` is only `number`, `text` or `date`.
- `matches(text, "pattern")` needs the pattern written out in the formula, under 200 characters, with no repeated group that itself repeats (`(a+)+`) or has alternatives (`(a|b)*`): those can freeze the server. Write the pattern without nesting instead. Backslashes work as in a JavaScript regular expression: in the formula write `\d` for a digit and `\s` for a space (in the JSON file that is `"\\d"`).
- Tools never read today's date. If a rule needs "today", add a date input.
- Formulas are spreadsheet-like: `+ - * /`, comparisons, `and`/`or`/`not`, and only the listed operations.
- `kind: "precondition"` rejects inputs that can't be worked with (dividing by zero). `kind: "check"` reports a pass or fail in the result. Use `severity: "warning"` for advice.
- **Examples** are real past cases. Copy the inputs exactly as the person gave them, and copy what the AI answered then into `expected`, even if it was wrong. Rote reports where the tool and the old answer differ. Rule ids in `expected` take `true` (passed) or `false` (failed).
- Every quote and example value must appear verbatim in the cited chat, or Rote drops it.
