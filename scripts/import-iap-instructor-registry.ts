import fs from "fs";
import path from "path";
import { importInstructorRegistryFromCsvText } from "../lib/iap-als-bls/instructorRegistryImport";

/**
 * Private CLI importer for IAP_Instructor_Registry_Import_2026_PRIVATE.csv
 * and cross-check IAP_Nomination_ALS_ID_Lookup_PRIVATE.csv.
 *
 * Prints ONLY aggregate numeric counts; never prints emails, IDs, or personal data.
 */
async function main() {
  const baseDir = path.join(process.cwd(), "private-data", "iap-instructor-registry");
  const masterPath = path.join(
    baseDir,
    "IAP_Instructor_Registry_Import_2026_PRIVATE.csv"
  );
  const lookupPath = path.join(
    baseDir,
    "IAP_Nomination_ALS_ID_Lookup_PRIVATE.csv"
  );

  if (!fs.existsSync(masterPath)) {
    throw new Error(`Missing master CSV at ${masterPath}`);
  }

  const masterCsvText = fs.readFileSync(masterPath, "utf8");
  const lookupCsvText = fs.existsSync(lookupPath)
    ? fs.readFileSync(lookupPath, "utf8")
    : undefined;

  const report = await importInstructorRegistryFromCsvText({
    masterCsvText,
    lookupCsvText,
  });

  console.log("IAP Instructor Registry Import Summary:", JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("Import failed:", err?.message || err);
  process.exit(1);
});

