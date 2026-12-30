import 'server-only'
import { join } from 'node:path'
import { open } from './quote.ts'

const store = globalThis as unknown as { quoteDb?: ReturnType<typeof open> }
export const db = () => store.quoteDb ??= open(process.env.QUOTE_DB ?? join(process.cwd(), 'quote.db'))
