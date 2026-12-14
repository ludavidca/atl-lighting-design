import { onRequest } from 'firebase-functions/https'
import { findOldAddress } from './find.ts'
import table from './table.json' with { type: 'json' }

const NOT_FOUND =
  '<!doctype html><meta charset="utf-8"><title>Page not found · 找不到页面</title>' +
  '<p>Page not found. <a href="/">Home</a></p><p>找不到页面。<a href="/cn">返回首页</a></p>'

export const oldAddress = onRequest({ memory: '128MiB' }, (request, response) => {
  const to = findOldAddress(table, new URL(request.originalUrl, 'https://site'))
  if (to) {
    response.set('Cache-Control', 'public, max-age=86400').redirect(301, to)
  } else {
    response.status(404).type('html').send(NOT_FOUND)
  }
})
