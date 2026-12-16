import type { IncomingMessage } from 'node:http'

type ApiResponse = {
  setHeader(name: string, value: string): void
  status(code: number): ApiResponse
  json(body: unknown): void
}

declare function handler(req: IncomingMessage, res: ApiResponse): Promise<void>

export default handler
