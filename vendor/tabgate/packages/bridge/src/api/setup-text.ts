import { apiUrl } from "./address";
import { CHAT_MODEL } from "./chat/request-parts";
import { IMAGE_MODEL } from "./pictures/picture-request";

/** What a person needs to use the API from a program. Contains the key. */
export const setupText = (hostName: string, port: number, token: string): string => {
  const url = apiUrl(port);
  return `${hostName}'s local API speaks the OpenAI API.

Base URL: ${url}
API key: ${token}
Chat model: ${CHAT_MODEL}
Picture model: ${IMAGE_MODEL}

Python:

from openai import OpenAI

client = OpenAI(base_url="${url}", api_key="${token}", timeout=1800, max_retries=0)

answer = client.chat.completions.create(
    model="${CHAT_MODEL}",
    messages=[{"role": "user", "content": "Write a haiku about rain. Answer in one code block."}],
)
print(answer.choices[0].message.content)

picture = client.images.generate(model="${IMAGE_MODEL}", prompt="A red boat", size="1024x1536")

Good to know:
- Ask Gemini for the answer in one code block. Only the longest code block comes back.
- Give your program a timeout of 30 minutes and no repeats. One request runs at a time, and a picture takes long.
- From Node, stream chat answers. Node gives up after five minutes without an answer.
- ${hostName} and Chrome must be open. The extension was loaded unpacked, so Chrome needs Developer mode, and the extension presses Flow's button with its debugger permission.
- This works in your own Google account. Google may restrict an account that uses automation, and the extension presses a button that Flow wants a person to press.
- Keep this key private. Any program on this computer that has it can use your Gemini and Flow.
`;
};
