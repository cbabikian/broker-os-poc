/**
 * 4a (B): demo exports for the checklist importer. Fictional Summit Realty data only; the column layouts are
 * POC assumptions about what TD, zipForms and Workspace exports look like (validate on real exports).
 */
import type { ImportSource } from "./importer";

export const IMPORT_SAMPLES: Record<ImportSource, { fileName: string; csv: string }> = {
  td: {
    fileName: "SummitRealty_TD_Checklists_export.csv",
    csv: `Checklist Name,Section,Item,Form,Transaction Type,Side,Mandatory,Item Type
Summit Buyer Checklist,Listing,Information About Brokerage Services,IABS 1-0,Residential Sale,Buyer,Yes,Form
Summit Buyer Checklist,Listing,Buyer's Representation Agreement,TXR 1501,Residential Sale,Buyer,Yes,Form
Summit Buyer Checklist,Under Contract,Residential Contract,TREC 20-17,Residential Sale,Buyer,Yes,Form
Summit Buyer Checklist,Under Contract,Third Party Financing Addendum,TREC 40-10,Residential Sale,Buyer,Yes,Form
Summit Buyer Checklist,Under Contract,Summit Wire Fraud Advisory (signed),,Residential Sale,Buyer,Yes,Form
Summit Buyer Checklist,Under Contract,Earnest money receipt from title,,Residential Sale,Buyer,Yes,Document
Summit Buyer Checklist,Under Contract,Order the home warranty,,Residential Sale,Buyer,No,Task
Summit Buyer Checklist,Closing,Commission Disbursement Authorization,,Residential Sale,Buyer,Yes,Form
Summit Buyer Checklist,Closing,Confirm wire instructions by phone with title,,Residential Sale,Buyer,Yes,Task
Summit Buyer Checklist,Post Closing,Closing Disclosure / HUD-1 Settlement,,Residential Sale,Buyer,Yes,Document
Summit Buyer Checklist,Post Closing,Send the one-year anniversary card,,Residential Sale,Buyer,No,Task
Summit Listing Checklist,Listing,Listing Agreement (Exclusive Right to Sell),TXR 1101,Residential Sale,Seller,Yes,Form
Summit Listing Checklist,Listing,Seller's Disclosure Notice,TXR 1406,Residential Sale,Seller,Yes,Form
Summit Listing Checklist,Listing,Book listing photos with Summit's photographer,,Residential Sale,Seller,Yes,Task
Summit Listing Checklist,Listing,Lockbox serial number on file,,Residential Sale,Seller,,
Summit Listing Checklist,Marketing,Weekly owner update sent,,Residential Sale,Seller,No,Task
Summit Listing Checklist,Under Contract,Residential Contract,TREC 20-17,Residential Sale,Seller,Yes,Form
Summit Listing Checklist,Closing,Commission Disbursement Authorization,,Residential Sale,Seller,Yes,Form
Summit Listing Checklist,Closing,Final walk-through done,,Residential Sale,Seller,,Task
Summit Listing Checklist,Post Closing,Review Settlement Statement,,Residential Sale,Seller,Yes,Document
Summit Listing Checklist,Archive,Shred paper file after 7 years,,Residential Sale,Seller,,
`,
  },
  zipforms: {
    fileName: "SummitRealty_zipForms_Checklist_export.csv",
    csv: `Checklist,Stage,Document,Library Form,Required,Status
Buyer Side,Pre-Listing,Information about Brokerage Services,TXR-2501,Required,Active
Buyer Side,Under Contract,Residential Contract,TREC-20,Required,Active
Buyer Side,Under Contract,Addendum for Property Subject to Mandatory Membership,TREC-36,If Applicable,Active
Buyer Side,Under Contract,Lender pre-approval letter,,Optional,Active
Buyer Side,Under Contract,Summit Referral Agreement,,Required,Active
Buyer Side,Closing,Commission Disbursement Authorization,,Required,Active
Buyer Side,Closing,Schedule the final walk-through,,Optional,Active
Listing Side,Pre-Listing,Listing Agreement,TXR-1101,Required,Active
Listing Side,Pre-Listing,Seller's Disclosure Notice,TXR-1406,Required,Active
Listing Side,Listing,Market the listing in three places (MLS, Summit site, social),,Required,Active
Listing Side,Under Contract,Amendment to Contract,TREC-39,If Applicable,Active
Listing Side,Closed,Closing Disclosure,,Required,Active
Listing Side,Closed,Broker review complete,,Required,Rapid Review
`,
  },
  workspace: {
    fileName: "SummitRealty_Workspace_TransactionDocumentRules.csv",
    csv: `SiteTag,ProfileName,ConfigKey,Category,Type,Side,Phase,DocumentType,DocumentTitle,Requirement,Exemptible,Modifiers
SUMMIT,Summit TX Residential,TX,Res,Sale,Buyer,Start,Contract,Information about Brokerage Services,Required,Y,
SUMMIT,Summit TX Residential,TX,Res,Sale,Buyer,Contract,Contract,Residential Contract,Required,N,
SUMMIT,Summit TX Residential,TX,Res,Sale,Buyer,Contract,Addendum,Third Party Financing Addendum,Required,Y,CONM
SUMMIT,Summit TX Residential,TX,Res,Sale,Buyer,Contract,Collateral,Summit Wire Fraud Advisory (signed),Required,N,
SUMMIT,Summit TX Residential,TX,Res,Sale,Buyer,Contract,Collateral,Survey ordered confirmation,Suggested,N,
SUMMIT,Summit TX Residential,TX,Res,Sale,Buyer,Confirmation,Funding,Commission Disbursement Authorization,Required,N,
SUMMIT,Summit TX Residential,TX,Res,Sale,Buyer,PostClosing,Contract,Closing Disclosure / HUD-1 Settlement,Required,N,
SUMMIT,Summit TX Residential,TX,Res,Sale,Seller,Start,Contract,Listing Agreement (Exclusive Right to Sell),Required,Y,
SUMMIT,Summit TX Residential,TX,Res,Sale,Seller,Start,Collateral,Listing photos approved by the broker,Suggested,N,
SUMMIT,Summit TX Residential,TX,Res,Sale,Seller,Contract,Contract,Seller's Disclosure Notice (Signed by all parties),Required,Y,LAND
SUMMIT,Summit TX Residential,TX,Res,Sale,Seller,Confirmation,Funding,Commission Disbursement Authorization,Required,N,
SUMMIT,Summit TX Residential,TX,Res,Lease,Tenant,TermStart,Contract,Residential Lease Application,Required,N,
SUMMIT,Summit TX Residential,TX,Res,Lease,Landlord,TermContract,Contract,Residential Lease Agreement,Required,N,
`,
  },
  generic: {
    fileName: "competitor_checklist_export.csv",
    csv: `title,phase,level,kind,transaction type,side
Agency disclosure signed,Intake,Required,Document,Sale,Buyer
Purchase agreement,Under contract,Required,Document,Sale,Buyer
Inspection scheduled,Under contract,Suggested,Task,Sale,Buyer
Appraisal received,Under contract,Optional,Document,Sale,Buyer
Commission instructions to title,Closing,Required,Document,Sale,Any
Listing agreement,Intake,Required,Document,Sale,Seller
Pricing strategy call with the broker,Intake,Suggested,Task,Sale,Seller
Open house held,Marketing,Optional,Task,Sale,Seller
Keys handed over,Closed,Required,Task,Sale,Seller
Office party RSVP,,,,,
`,
  },
};
