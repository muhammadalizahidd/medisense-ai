import { describe, expect, it } from "vitest";
import { readBankCsv } from "./bank-csv";

describe("readBankCsv", () => {
  it("reads a file with headings, and only money coming in", () => {
    const out = readBankCsv(
      'Date,Description,Debit,Credit,Balance\n01/12/2026,"DIRECT CREDIT, PLANCO INV-1042",,"1,250.50",9000\n02/12/2026,BANK FEE,10.00,,8990\n',
    );
    expect(out.rows).toEqual([
      {
        date: "2026-12-01",
        amount: 1250.5,
        reference: "INV-1042",
        description: "DIRECT CREDIT, PLANCO INV-1042",
      },
    ]);
    expect(out.skipped).toBe(0);
  });

  it("reads the plain date, amount, description layout", () => {
    const out = readBankCsv(
      '3/12/2026,"+200.00","TRANSFER REF 88","+500.00"\r\n4/12/2026,"-20.00","CARD","480"',
    );
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]).toMatchObject({ date: "2026-12-03", amount: 200, reference: "88" });
  });

  it("uses the bank's reference column when there is one", () => {
    const out = readBankCsv("Date,Amount,Reference,Narrative\n5 Dec 2026,75,RCPT-9,PAYMENT 12");
    expect(out.rows[0]?.reference).toBe("RCPT-9");
  });

  it("counts rows it can't read, and says when a file has no usable columns", () => {
    expect(readBankCsv("Date,Amount\n31/02/2026,50\n1/12/2026,60").skipped).toBe(1);
    expect(readBankCsv("Date,Notes\n1/12/2026,hello").error).toMatch(/Amount or Credit/);
    expect(readBankCsv("").error).toMatch(/empty/);
  });
});
