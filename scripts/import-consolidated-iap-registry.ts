import fs from "fs";
import path from "path";
import { importConsolidatedReconciliationCsv } from "../lib/iap-als-bls/consolidatedReconciliationImport";

/**
 * Private CLI runner for importing the validated three-way reconciliation CSV.
 * Outputs ONLY aggregate counts; never logs names, emails, or mobile numbers.
 */
async function main() {
  const csvPath = path.join(
    process.cwd(),
    "private-data",
    "iap-instructor-registry",
    "iap_three_way_reconciliation_20261224.csv"
  );
  if (!fs.existsSync(csvPath)) {
    throw new Error(`Missing consolidated reconciliation CSV at ${csvPath}`);
  }
  const csvText = fs.readFileSync(csvPath, "utf8");
  const report = await importConsolidatedReconciliationCsv({ csvText });
  console.log("Consolidated Reconciliation Import Report:", JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("Consolidated import failed:", err?.message || err);
  process.exit(1);
});

