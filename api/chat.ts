import type { IncomingMessage, ServerResponse } from 'http';
import { handleChatRequest } from './_chatCore.js';

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
) {
  await handleChatRequest(req, res);
}
