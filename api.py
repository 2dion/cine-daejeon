from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
import psycopg2
from psycopg2.extras import RealDictCursor
import os
from dotenv import load_dotenv
import datetime
from fastapi.staticfiles import StaticFiles
from psycopg2 import pool

load_dotenv()

app = FastAPI(title="Cinema Logger API")

from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

os.makedirs("static/posters", exist_ok=True)
app.mount("/static", StaticFiles(directory="static"), name="static")

# 이 API를 호출할 수 있는 공식 웹사이트 주소
# - https://cine-daejeon.2dion.com (Cloudflare Workers 프로덕션)
# - https://cine-daejeon.vercel.app 및 2-dion 팀의 Vercel Preview 도메인
ALLOWED_SITE_ORIGIN = r"https://(?:cine-daejeon\.2dion\.com|cine-daejeon(?:-[a-zA-Z0-9-]+-2-dion)?\.vercel\.app)"

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=rf"^{ALLOWED_SITE_ORIGIN}$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from fastapi import Request
from fastapi.responses import JSONResponse
import re

@app.middleware("http")
async def verify_origin(request: Request, call_next):
    # API 엔드포인트에 대해서만 검사 (이미지나 기타 경로는 예외)
    if request.url.path.startswith("/api/"):
        origin = request.headers.get("origin", "")
        referer = request.headers.get("referer", "")
        
        # 허용할 도메인 패턴 (위 ALLOWED_SITE_ORIGIN 과 같은 목록)
        allowed_pattern = rf"^{ALLOWED_SITE_ORIGIN}(/.*)?$"
        
        is_allowed = re.match(allowed_pattern, origin) or re.match(allowed_pattern, referer)
        
        if not is_allowed:
            return JSONResponse(
                status_code=403,
                content={"error": "Forbidden", "message": "API에 직접 접근할 수 없습니다. 공식 웹사이트를 이용해 주세요."}
            )
            
    return await call_next(request)

@app.middleware("http")
async def add_cache_control_header(request: Request, call_next):
    response = await call_next(request)
    if request.method == "GET":
        if request.url.path.startswith("/api/"):
            # 크롤링은 하루 한 번 일어나지만, 즉각적인 업데이트 반영을 위해 10분(600초)만 캐싱합니다.
            # 이렇게 하면 트래픽이 폭주해도 서버 부하는 10분에 1번만 발생하며, 크롤링 직후 최대 10분 이내에 새 데이터가 모든 사용자에게 동기화됩니다.
            response.headers["Cache-Control"] = "public, max-age=600, s-maxage=600, stale-while-revalidate=60"
        elif request.url.path.startswith("/static/"):
            # 이미지 파일은 한 번 생성되면 절대 안 바뀌므로 1년(31536000초) 완전 캐싱 (서버 부하 99% 감소)
            response.headers["Cache-Control"] = "public, max-age=31536000, s-maxage=31536000, immutable"
    return response

db_pool = None

@app.on_event("startup")
def startup():
    global db_pool
    # 1~10개의 커넥션을 유지하여 소규모 서버 리소스를 절약하고 응답속도 향상
    db_pool = pool.SimpleConnectionPool(1, 10, os.getenv("DATABASE_URL"))

@app.on_event("shutdown")
def shutdown():
    if db_pool:
        db_pool.closeall()

@app.get("/api/movies")
@limiter.limit("60/minute")
def get_movies(
    request: Request,
    date: str = Query(None, description="YYYYMMDD format"),
    is_indie: bool = Query(None),
    special_format: bool = Query(None)
):
    if not date:
        date = datetime.datetime.now().strftime("%Y%m%d")
        
    try:
        kst = datetime.timezone(datetime.timedelta(hours=9))
        base_date = datetime.datetime.strptime(date, "%Y%m%d").replace(tzinfo=kst)
        start_date = base_date + datetime.timedelta(hours=6)
        end_date = start_date + datetime.timedelta(days=1)
    except ValueError:
        return {"error": "Invalid date format. Use YYYYMMDD"}

    conn = db_pool.getconn()
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        
        query = """
            SELECT 
                m.id, m.title, m.poster_url as poster, m.runtime, m.rating, m.genre, 
                m.director, m.actors, m.synopsis, m.is_indie, m.trailer_url, m.special_formats, m.release_date, m.rerelease_date,
                json_agg(
                    json_build_object(
                        'time', to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'HH24:MI'),
                        'format', array_to_string(s.format_tags, ', '),
                        'theater', t.name,
                        'theater_id', t.id,
                        'theater_district', t.district,
                        'booking_url', REPLACE(REPLACE(t.booking_url, '{date}', to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'YYYYMMDD')), '{date_dash}', to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD')),
                        'format_tags', s.format_tags,
                        'is_dubbed', s.is_dubbed,
                        'timestamp', to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI:SS"+09:00"')
                    ) ORDER BY s.start_at
                ) as schedules
            FROM movies m
            JOIN schedules s ON m.id = s.movie_id
            JOIN theaters t ON s.theater_id = t.id
            WHERE s.start_at >= %s AND s.start_at < %s
              AND t.is_active = TRUE
        """
        params = [start_date, end_date]
        
        if is_indie is True:
            query += " AND m.is_indie = TRUE"
            
        query += " GROUP BY m.id"
        
        cur.execute(query, tuple(params))
        rows = cur.fetchall()
        
        result = []
        for row in rows:
            # Check special format filtering after group if needed
            if special_format is True and (not row['special_formats'] or len(row['special_formats']) == 0):
                continue
                
            # Format the response to match App.jsx expectations
            import re
            desc_parts = []
            if row['synopsis']:
                formatted_synopsis = re.sub(r'([.?!]+)\s*(?=[^\s])', r'\1<br>', row['synopsis'])
                formatted_synopsis = formatted_synopsis.replace('\n', '<br>')
                desc_parts.append(formatted_synopsis)
                
            movie = {
                "id": row['id'],
                "title": row['title'],
                "poster": row['poster'],
                "duration": f"{row['runtime']}분" if row['runtime'] else "정보 없음",
                "rating": row['rating'] or "ALL",
                "genres": [g.strip() for g in row['genre'].split(",")] if row['genre'] else [],
                "formats": row['special_formats'] if row['special_formats'] else [],
                "is_indie": row['is_indie'],
                "release_date": row['release_date'].strftime('%Y.%m.%d') if row['release_date'] else None,
                "rerelease_date": row['rerelease_date'].strftime('%Y.%m.%d') if row.get('rerelease_date') else None,
                "director": row['director'],
                "actors": row['actors'],
                "desc": "<br><br>".join(desc_parts),
                "trailer_url": row['trailer_url'],
                "schedules": row['schedules']
            }
            result.append(movie)
            
        # 스케줄 많은 순(내림차순) 정렬
        result.sort(key=lambda x: len(x['schedules']), reverse=True)
            
        cur.close()
    finally:
        db_pool.putconn(conn)
    return result


@app.get("/api/movies/all")
@limiter.limit("30/minute")
def get_all_movies(request: Request):
    conn = db_pool.getconn()
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        
        query = """
            SELECT 
                m.id, m.title, m.poster_url as poster, m.runtime, m.rating, m.genre, 
                m.director, m.actors, m.synopsis, m.is_indie, m.trailer_url, m.special_formats, m.release_date, m.rerelease_date,
                COALESCE(
                    m.release_date > CURRENT_DATE, 
                    (SELECT MIN(start_at) > CURRENT_DATE + interval '1 day' FROM schedules s WHERE s.movie_id = m.id), 
                    FALSE
                ) as is_upcoming
            FROM movies m
            ORDER BY m.title
        """
        cur.execute(query)
        rows = cur.fetchall()
        
        result = []
        for row in rows:
            import re
            desc_parts = []
            if row['synopsis']:
                formatted_synopsis = re.sub(r'([.?!]+)\s*(?=[^\s])', r'\1<br>', row['synopsis'])
                formatted_synopsis = formatted_synopsis.replace('\n', '<br>')
                desc_parts.append(formatted_synopsis)
                
            movie = {
                "id": row['id'],
                "title": row['title'],
                "poster": row['poster'],
                "duration": f"{row['runtime']}분" if row['runtime'] else "정보 없음",
                "rating": row['rating'] or "ALL",
                "genres": [g.strip() for g in row['genre'].split(",")] if row['genre'] else [],
                "formats": row['special_formats'] if row['special_formats'] else [],
                "is_indie": row['is_indie'],
                "release_date": row['release_date'].strftime('%Y.%m.%d') if row['release_date'] else None,
                "rerelease_date": row['rerelease_date'].strftime('%Y.%m.%d') if row.get('rerelease_date') else None,
                "is_upcoming": row['is_upcoming'],
                "director": row['director'],
                "actors": row['actors'],
                "desc": "<br><br>".join(desc_parts),
                "trailer_url": row['trailer_url'],
                "schedules": []
            }
            result.append(movie)
            
        cur.close()
    finally:
        db_pool.putconn(conn)
    return result


@app.get("/api/theaters")
@limiter.limit("60/minute")
def get_theaters(request: Request):
    conn = db_pool.getconn()
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute("SELECT id, name, brand, address, district, lat, lng, parking_info, booking_url FROM theaters WHERE is_active = TRUE;")
        rows = cur.fetchall()
        cur.close()
    finally:
        db_pool.putconn(conn)
    return rows


@app.get("/api/theaters/{theater_id}/schedules")
@limiter.limit("60/minute")
def get_theater_schedules(request: Request, theater_id: int, date: str = Query(None)):
    if not date:
        date = datetime.datetime.now().strftime("%Y%m%d")
        
    try:
        kst = datetime.timezone(datetime.timedelta(hours=9))
        base_date = datetime.datetime.strptime(date, "%Y%m%d").replace(tzinfo=kst)
        start_date = base_date + datetime.timedelta(hours=6)
        end_date = start_date + datetime.timedelta(days=1)
    except ValueError:
        return {"error": "Invalid date format. Use YYYYMMDD"}

    conn = db_pool.getconn()
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        
        cur.execute("""
            SELECT 
                to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'HH24:MI') as time,
                m.title,
                s.format_tags,
                s.is_dubbed,
                REPLACE(REPLACE((SELECT booking_url FROM theaters WHERE id = s.theater_id), '{date}', to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'YYYYMMDD')), '{date_dash}', to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD')) as booking_url,
                to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI:SS"+09:00"') as timestamp
            FROM schedules s
            JOIN movies m ON s.movie_id = m.id
            WHERE s.theater_id = %s
              AND s.start_at >= %s AND s.start_at < %s
            ORDER BY s.start_at
        """, (theater_id, start_date, end_date))
        
        rows = cur.fetchall()
        cur.close()
    finally:
        db_pool.putconn(conn)
    return rows

@app.get("/api/movies/{movie_id}/schedules")
@limiter.limit("60/minute")
def get_movie_schedules(request: Request, movie_id: str, date: str = Query(None)):
    if not date:
        date = datetime.datetime.now().strftime("%Y%m%d")
        
    try:
        kst = datetime.timezone(datetime.timedelta(hours=9))
        base_date = datetime.datetime.strptime(date, "%Y%m%d").replace(tzinfo=kst)
        start_date = base_date + datetime.timedelta(hours=6)
        end_date = start_date + datetime.timedelta(days=1)
    except ValueError:
        return {"error": "Invalid date format. Use YYYYMMDD"}

    conn = db_pool.getconn()
    try:
        cur = conn.cursor(cursor_factory=RealDictCursor)
        
        cur.execute("""
            SELECT 
                to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'HH24:MI') as time,
                array_to_string(s.format_tags, ', ') as format,
                t.name as theater,
                t.id as theater_id,
                t.district as theater_district,
                REPLACE(REPLACE(t.booking_url, '{date}', to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'YYYYMMDD')), '{date_dash}', to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD')) as booking_url,
                s.format_tags,
                s.is_dubbed,
                to_char(s.start_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI:SS"+09:00"') as timestamp
            FROM schedules s
            JOIN theaters t ON s.theater_id = t.id
            WHERE s.movie_id = %s
              AND s.start_at >= %s AND s.start_at < %s
              AND t.is_active = TRUE
            ORDER BY s.start_at
        """, (movie_id, start_date, end_date))
        
        rows = cur.fetchall()
        cur.close()
    finally:
        db_pool.putconn(conn)
    return rows

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("api:app", host="0.0.0.0", port=8000, reload=True)
