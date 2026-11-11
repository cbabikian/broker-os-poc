/**
 * Demo switch (Dan, 2026-11-11): hide every AI surface at once, so the product can be shown without AI and then
 * with it. Per viewer (session), mirrored here by the store on every update, the same way review grants are, so
 * pure domain code (isAiFile) and every component read one flag. Hidden means: no AI panels, badges, summaries,
 * price cards or metering, and the 4c files behave like ordinary files. The licence itself is untouched.
 */
import type { AppData } from "./types";

let HIDDEN = false;
export const setAiHidden = (v: boolean | undefined) => {
  HIDDEN = Boolean(v);
};
export const aiHidden = () => HIDDEN;
/** AI is licensed and shown. Use this, not `licenses.aiReview`, anywhere a person would see or trigger AI. */
export const aiOn = (data: AppData) => !HIDDEN && data.licenses.aiReview;
