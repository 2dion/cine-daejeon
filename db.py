import os
import psycopg2
import datetime
from api_client import fetch_movie_detail
from dotenv import load_dotenv

load_dotenv()

movie_detail_cache = {}

def get_theater_id(cur, theater_name):
    theater_name = theater_name.strip()
    cur.execute("SELECT id FROM theaters WHERE name = %s LIMIT 1;", (theater_name,))
    result = cur.fetchone()
    if result: return result[0]
        
    compact_name = theater_name.replace(" ", "")
    cur.execute("""
        SELECT id FROM theaters 
        WHERE REPLACE(name, ' ', '') LIKE '%%' || %s || '%%'
           OR %s LIKE '%%' || REPLACE(name, ' ', '') || '%%'
        LIMIT 1;
    """, (compact_name, compact_name))
    result = cur.fetchone()
    return result[0] if result else None

def delete_past_schedules(cur):
    try:
        # 과거 스케줄 삭제
        cur.execute("DELETE FROM schedules WHERE start_at < NOW() - INTERVAL '1 day';")
        print("✅ 어제 이전의 과거 스케줄 삭제 완료.")
        
        # 삭제할 영화 ID 찾기
        cur.execute("""
            SELECT id FROM movies 
            WHERE id NOT IN (SELECT movie_id FROM schedules)
              AND created_at < NOW() - INTERVAL '3 days';
        """)
        old_movies = cur.fetchall()
        
        for (old_id,) in old_movies:
            for ext in ['.jpg', '.webp']:
                poster_path = f"static/posters/{old_id}{ext}"
                if os.path.exists(poster_path):
                    try:
                        os.remove(poster_path)
                    except Exception as e:
                        print(f"Failed to delete old poster {poster_path}: {e}")
        
        # 스케줄이 없고, 생성된지 3일 이상 지난 상영 종료 영화 정보 삭제
        cur.execute("""
            DELETE FROM movies 
            WHERE id NOT IN (SELECT movie_id FROM schedules)
              AND created_at < NOW() - INTERVAL '3 days';
        """)
        print("✅ 상영 스케줄이 없고 등록된 지 3일 이상 지난 과거 영화 정보 삭제 완료.")
    except Exception as e:
        print("과거 스케줄/영화 삭제 실패:", e)

def save_data_to_db(movie_data_list):
    if not movie_data_list: return
        
    conn = psycopg2.connect(os.getenv("DATABASE_URL"))
    cur = conn.cursor()
    
    try:
        for data in movie_data_list:
            theater_name = data["theater_name"]
            raw_title = data["title"]
            movie_cd = data["movie_cd"]
            screen_name = data["screen"]
            start_times = data["start_times"]
            special_formats = data["special_formats"]
            date_str = data["date_str"]
            
            if not movie_cd: continue

            theater_id = get_theater_id(cur, theater_name)
            if not theater_id: continue
                
            pure_title = raw_title.split('(')[0].strip()
            is_dubbed = '더빙' in raw_title
            
            if movie_cd not in movie_detail_cache:
                print(f"Fetching details for movie {pure_title} ({movie_cd})...")
                detail = fetch_movie_detail(movie_cd, pure_title)
                movie_detail_cache[movie_cd] = detail
            
            dtl = movie_detail_cache[movie_cd]
            cur.execute("""
                INSERT INTO movies (id, title, rating, runtime, poster_url, genre, release_date, rerelease_date, synopsis, director, actors, is_indie, trailer_url)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                ON CONFLICT (id) DO UPDATE SET
                    title = EXCLUDED.title,
                    rating = EXCLUDED.rating,
                    runtime = EXCLUDED.runtime,
                    poster_url = EXCLUDED.poster_url,
                    genre = EXCLUDED.genre,
                    release_date = EXCLUDED.release_date,
                    rerelease_date = EXCLUDED.rerelease_date,
                    synopsis = EXCLUDED.synopsis,
                    director = EXCLUDED.director,
                    actors = EXCLUDED.actors,
                    is_indie = EXCLUDED.is_indie,
                    trailer_url = EXCLUDED.trailer_url
                RETURNING id;
            """, (movie_cd, pure_title, dtl["rating"], dtl["runtime"], dtl["poster_url"], 
                  dtl["genre"], dtl["release_date"], dtl.get("rerelease_date"), dtl["synopsis"], dtl["director"], dtl["actors"], dtl["is_indie"], dtl["trailer_url"]))
            
            base_date = datetime.datetime.strptime(date_str, '%Y%m%d')
            for time_str in start_times:
                hour, minute = map(int, time_str.split(':'))
                extra_days = hour // 24
                real_hour = hour % 24
                real_date = base_date + datetime.timedelta(days=extra_days)
                dt_str = f"{real_date.strftime('%Y-%m-%d')} {real_hour:02d}:{minute:02d}:00+09:00"
                
                cur.execute("""
                    INSERT INTO schedules (movie_id, theater_id, screen_name, start_at, is_dubbed, format_tags)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    ON CONFLICT (movie_id, theater_id, screen_name, start_at) 
                    DO UPDATE SET 
                        is_dubbed = EXCLUDED.is_dubbed,
                        format_tags = EXCLUDED.format_tags,
                        updated_at = NOW();
                """, (movie_cd, theater_id, screen_name, dt_str, is_dubbed, list(special_formats)))
                
        conn.commit()
        
        # Update movies table with aggregated special_formats from schedules
        cur.execute("""
            UPDATE movies m
            SET special_formats = (
                SELECT array_agg(DISTINCT f)
                FROM schedules s, unnest(s.format_tags) f
                WHERE s.movie_id = m.id
            )
        """)
        conn.commit()
        
    except Exception as e:
        conn.rollback()
        print(f"🚨 데이터 저장 중 에러 발생: {e}")
        
    finally:
        cur.close()
        conn.close()
