export const associationId = '11111111-1111-4111-8111-111111111111'
export const secondaryAssociationId = '22222222-2222-4222-8222-222222222222'
export const ranchIds = ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4'] as const
export const userIds = ['bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2'] as const

export function json(data: unknown, status = 200): Response {
  return Response.json({ success: true, data, meta: {} }, { status })
}

export function fail(status: number, message: string, code?: string): Response {
  return Response.json({ success: false, error: { message, code } }, { status })
}

export function page(rows: readonly unknown[], url: URL): Response {
  const number = Number(url.searchParams.get('page') ?? 1)
  const size = Number(url.searchParams.get('page_size') ?? 25)
  if (!Number.isInteger(number) || number < 1 || !Number.isInteger(size) || size < 1 || size > 100) {
    return fail(400, 'La página solicitada no es válida.')
  }
  const total = Math.max(Math.ceil(rows.length / size), 1)
  if (number > total) return fail(404, 'La página solicitada no existe.')
  return Response.json({ success: true, data: rows.slice((number - 1) * size, number * size), meta: {
    pagination: { page: number, page_size: size, total_items: rows.length, total_pages: total, has_next: number < total, has_previous: number > 1 },
  } })
}
