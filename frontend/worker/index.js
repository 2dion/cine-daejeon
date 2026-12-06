// Cloudflare Worker: /api/* 와 /static/* 요청을 백엔드(API 서버)로 넘겨 준다.
// vercel.json의 rewrite 규칙과 같은 역할이다.
//
// 왜 필요한가:
// API가 돌려주는 포스터 주소는 "/static/posters/123.webp" 같은 상대경로라서,
// 브라우저는 이 사이트 주소(cine-daejeon.2dion.com)로 이미지를 요청한다.
// 이 Worker가 없으면 그 요청이 index.html로 떨어져 포스터가 깨진다.
//
// 그 밖의 모든 경로는 이 Worker를 거치지 않고 dist/ 정적 파일로 바로 응답한다
// (wrangler.jsonc 의 run_worker_first 참고).

const IMAGE_TYPES = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  avif: 'image/avif',
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const isStatic = url.pathname.startsWith('/static/')
    const isApi = url.pathname.startsWith('/api/')

    if (!isStatic && !isApi) {
      return env.ASSETS.fetch(request)
    }

    // 같은 경로·쿼리로 백엔드에 요청한다. 메서드와 헤더(Referer 포함)는 그대로 전달된다.
    const target = new URL(url.pathname + url.search, env.API_ORIGIN)
    const upstream = await fetch(new Request(target, request))

    if (!isStatic || !upstream.ok) {
      return upstream
    }

    // 백엔드가 .webp 파일을 text/plain 으로 내려보내는 경우가 있어, 확장자에 맞는 이미지 형식으로 바로잡는다.
    const extension = url.pathname.split('.').pop().toLowerCase()
    const imageType = IMAGE_TYPES[extension]
    const currentType = upstream.headers.get('content-type') || ''
    if (!imageType || currentType.startsWith('image/')) {
      return upstream
    }

    const headers = new Headers(upstream.headers)
    headers.set('content-type', imageType)
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    })
  },
}
