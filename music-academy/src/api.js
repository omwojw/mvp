export async function api(url, body, method = body ? 'POST' : 'GET') {
  const res = await fetch('/api' + url, {
    method, body: body && JSON.stringify(body),
    headers: { Authorization: 'Bearer ' + (localStorage.token || '') },
  })
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status })
  return data
}
