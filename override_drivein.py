import urllib.request
from bs4 import BeautifulSoup
import re
import os
import psycopg2
import datetime
from dotenv import load_dotenv

def override_schedules():
    load_dotenv()
    conn = psycopg2.connect(os.getenv("DATABASE_URL"))
    cur = conn.cursor()
    
    try:
        # 1. 극장 ID 가져오기
        cur.execute("SELECT id FROM theaters WHERE name = '별빛영화마을 대전자동차극장'")
        row = cur.fetchone()
        if not row:
            print("🚨 자동차극장 정보를 DB에서 찾을 수 없습니다.")
            return
        theater_id = row[0]
        
        # 2. 오늘 이후의 기존 스케줄 삭제
        kst = datetime.timezone(datetime.timedelta(hours=9))
        now = datetime.datetime.now(kst)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        
        cur.execute("""
            DELETE FROM schedules 
            WHERE theater_id = %s AND start_at >= %s
        """, (theater_id, today_start))
        
        # 3. 공식 홈페이지 스크래핑
        url = "https://www.expocinema.co.kr/"
        req = urllib.request.Request(url)
        with urllib.request.urlopen(req) as response:
            html = response.read().decode("utf-8", errors="ignore")
            soup = BeautifulSoup(html, "html.parser")
            text = soup.get_text(separator="  ")
            text = re.sub(r'\s+', ' ', text)
            
            pattern = re.compile(r'(\(\s*\d+\s*관\s*\))|(\d+\s*회)\s+(.*?)\s+(pm\s*\d+:\d+|am\s*\d+:\d+)')
            matches = pattern.findall(text)
            
            current_screen = ""
            for match in matches:
                if match[0]:
                    current_screen = match[0].strip("()").replace(" ", "")
                else:
                    title_raw = match[2].strip()
                    title_clean = title_raw.replace(" ", "") # 공백 제거 후 검색용
                    time_raw = match[3].strip().replace(" ", "")
                    
                    # 시간 파싱 (pm8:10 -> 20:10)
                    is_pm = "pm" in time_raw.lower()
                    time_parts = re.findall(r'\d+', time_raw)
                    if len(time_parts) >= 2:
                        hour = int(time_parts[0])
                        minute = int(time_parts[1])
                        if is_pm and hour < 12:
                            hour += 12
                        elif not is_pm and hour == 12:
                            hour = 0
                            
                        # 오늘 날짜에 시간 결합
                        start_at = today_start.replace(hour=hour, minute=minute)
                        
                        # 영화 ID 찾기
                        cur.execute("SELECT id FROM movies WHERE replace(title, ' ', '') = %s LIMIT 1", (title_clean,))
                        movie_row = cur.fetchone()
                        
                        if movie_row:
                            movie_id = movie_row[0]
                            # 스케줄 추가
                            cur.execute("""
                                INSERT INTO schedules (movie_id, theater_id, screen_name, start_at)
                                VALUES (%s, %s, %s, %s)
                            """, (movie_id, theater_id, current_screen, start_at))
                            print(f"✅ 추가됨: {title_raw} ({current_screen}) {start_at.strftime('%H:%M')}")
                        else:
                            print(f"⚠️ DB에서 영화를 찾을 수 없음: {title_raw}")
                            
        conn.commit()
        print("✅ 별빛영화마을 대전자동차극장 스케줄 덮어쓰기 완료!")
        
    except Exception as e:
        conn.rollback()
        print(f"🚨 오버라이드 중 에러: {e}")
    finally:
        cur.close()
        conn.close()

if __name__ == "__main__":
    override_schedules()
