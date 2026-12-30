'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import * as q from '../lib/quote.ts'
import { db } from '../lib/server.ts'

export type State = { error: string; done?: number }
const guard = (f: () => void): State => {
  try { f() } catch (e) { if (e instanceof q.UserError) return { error: e.message }; throw e }
  revalidatePath('/', 'layout')
  return { error: '', done: Date.now() }
}
export async function createRequest(_: State, f: FormData): Promise<State> {
  let id = 0
  const s = guard(() => { id = q.addRequest(db(), { ...Object.fromEntries(f), spaces: f.getAll('spaces').map(String) }) })
  if (s.error) return s
  redirect('/requests/' + id)
}
export async function sendQuote(id: number, company: number, _: State, f: FormData) {
  return guard(() => { q.addQuote(db(), id, company, f.getAll('item').map(v => Number(v || 0)), Number(f.get('days')), String(f.get('note') ?? '')) })
}
export async function pickQuote(id: number, quote: number, _: State) {
  return guard(() => q.pick(db(), id, quote))
}
export async function sendMessage(quote: number, sender: string, _: State, f: FormData) {
  return guard(() => q.say(db(), quote, sender === 'company' ? 'company' : 'customer', f.get('text')))
}
