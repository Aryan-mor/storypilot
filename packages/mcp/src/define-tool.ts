import type { CallToolResult, ToolAnnotations } from "@modelcontextprotocol/server";
import type { z } from "zod";
import { toProblem, type Problem } from "@packages/core/problem";
import type { AppContext } from "./app-context";
import { isProblem, textResult, valueResult } from "./tool-result";

export interface AppTool {
  annotations: ToolAnnotations;
  description: string;
  input: z.ZodType;
  name: string;
  run: (app: AppContext, input: unknown) => Promise<CallToolResult>;
}

type Value<Output> = Exclude<Awaited<Output>, Problem>;

interface ToolSpec<Input extends z.ZodType, Output> {
  annotations: ToolAnnotations;
  /** Instead of the value as text, such as for a picture. */
  content?: (value: Value<Output>) => CallToolResult["content"];
  description: string;
  input: Input;
  name: string;
  /** A returned or thrown problem reaches the agent as an error. */
  run: (app: AppContext, input: z.output<Input>) => Output;
}

/** Something the app does beyond saving data, such as drawing or publishing. */
export const defineTool = <Input extends z.ZodType, Output>({
  content,
  input,
  run,
  ...about
}: ToolSpec<Input, Output>): AppTool => ({
  ...about,
  input,
  run: async (app, rawInput) => {
    try {
      const value = await run(app, input.parse(rawInput));
      if (isProblem(value)) {
        return textResult(value.problem, true);
      }
      return content
        ? { content: content(value as Value<Output>), isError: false }
        : valueResult(value);
    } catch (error) {
      return textResult(toProblem(error).problem, true);
    }
  },
});
