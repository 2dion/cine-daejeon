import os
import psycopg2
import datetime
from dotenv import load_dotenv
from crawler import crawl_movies
from db import delete_past_schedules, save_data_to_db
from override_drivein import override_schedules

load_dotenv()

def main():
    # 실행 시 어제 이전 과거 데이터 및 유예 기간(3일)이 지난 스케줄 없는 영화 삭제
    conn = psycopg2.connect(os.getenv("DATABASE_URL"))
    cur = conn.cursor()
    delete_past_schedules(cur)
    conn.commit()
    cur.close()
    conn.close()

    kst = datetime.timezone(datetime.timedelta(hours=9))
    target_date = datetime.datetime.now(kst)
    
    while True:
        date_str = target_date.strftime('%Y%m%d')
        print(f"\n[{date_str}] 상영스케줄 수집 시작...")
        
        crawled_data, has_schedules = crawl_movies(date_str)
        
        if not has_schedules:
            print(f"✅ '{date_str}'에 상영스케줄이 없습니다. 수집을 종료합니다.")
            break
            
        print(f"[{date_str}] {len(crawled_data)}개의 스케줄을 찾았습니다. DB에 저장합니다.")
        save_data_to_db(crawled_data)
        
        target_date += datetime.timedelta(days=1)
        
    print("\n[추가] 자동차극장 공식 홈페이지 맞춤형 스케줄 덮어쓰기 실행...")
    override_schedules()

    # 크롤링 완료 후 Vercel 캐시 비우기 (Deploy Hook 호출)
    vercel_hook_url = os.getenv("VERCEL_DEPLOY_HOOK_URL")
    if vercel_hook_url:
        print("\n[알림] Vercel Deploy Hook을 호출하여 캐시를 갱신합니다.")
        import requests
        try:
            res = requests.post(vercel_hook_url)
            print(f"Vercel Hook 응답: {res.status_code}")
        except Exception as e:
            print(f"Vercel Hook 호출 실패: {e}")

if __name__ == "__main__":
    main()
