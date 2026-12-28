import type { ChatOrder, ChatReport } from "./chat";
import type { PictureOrder, PictureReport } from "./pictures";

/** Everything the app asks the extension to do in a tab. */
export type JobOrder = ChatOrder | PictureOrder;

/** Everything the extension reports about it. */
export type JobReport = ChatReport | PictureReport;
